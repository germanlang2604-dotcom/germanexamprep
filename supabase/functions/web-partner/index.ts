// web-partner: the AI partner and the Prüferin's live questions in the
// Sprechen exam. Signed-in users only (their own attempt, in progress).
//
// POST { attempt_id, action: 'start', topic }
//   topic: Goethe '1' | '2'; telc B2 one of the seven topic keys; telc C1
//   'A1' | 'A2' (the server also picks the quote of the discussion).
//   Preparation is over: starts the transcript and takes one speaking
//   session of today's quota in one locked step (web_start_speaking: two
//   tabs at once take one; 429 { limit, resets_at } when used up). Repeating
//   it (reload, lost connection) takes nothing.
// POST { attempt_id, stage, fallback? }
//   Says the partner's / Prüferin's turn for an AI stage, built from the
//   transcript and the stage's material in web_solutions (the client never
//   sends it). Model gpt-6-luna, reasoning off, JSON answer; if the model
//   fails or takes longer than 8 s (or fallback: true), a prepared sentence
//   is used. Returns { say, endsWithQuestion, userStance, fallback }.
import { corsHeaders, reply, saveTranscript, sprechenContext } from '../_shared/web.ts';
import { anyStage, emptyTranscript, flowOf, notGerman } from '../_shared/sprechen.js';
import { applyReply, buildMessages, fallbackReply, lastUserText, MODEL, NOT_GERMAN, parseReply, stageReady } from './partner.js';
import { applyTelcReply, buildTelcMessages, telcFallback, telcFixedReply, telcLastUserText, telcStageReady } from './telc_partner.js';
import { applyTelcC1Reply, buildTelcC1Messages, pickQuote, telcC1Fallback, telcC1LastUserText, telcC1StageReady } from './telc_c1_partner.js';

const OPENAI_KEY = Deno.env.get('OPENAI_API_KEY')!;
const MODEL_TIMEOUT_MS = 8000;

async function callModel(messages: unknown[]) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), MODEL_TIMEOUT_MS);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({ model: MODEL, reasoning_effort: 'none', response_format: { type: 'json_object' }, max_completion_tokens: 400, messages }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return { content: d.choices?.[0]?.message?.content ?? '', usage: d.usage ?? null };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);
  let body: { attempt_id?: string; action?: string; topic?: string; stage?: string; fallback?: boolean };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' }, cors);
  }

  if (body.action === 'start') {
    const ctx = await sprechenContext(req, body.attempt_id, cors);
    if (ctx instanceof Response) return ctx;
    if (ctx.attempt.transcript?.started_at) return reply(200, { started: true, transcript: ctx.attempt.transcript }, cors);
    // Goethe: topic '1' or '2'; telc B2: one of the seven topic keys; telc C1: A1 or A2.
    const flow = flowOf(ctx.mod.content);
    const topics = flow.telc ? (ctx.mod.content.parts?.[flow.partnerPart]?.topics ?? []).map((t: { key: string }) => String(t.key)) : ['1', '2'];
    if (typeof body.topic !== 'string' || !topics.includes(body.topic)) return reply(400, { error: 'topic_required' }, cors);
    // Start and take one speaking session in one locked step (two tabs at
    // once take one session; an exam already started takes none).
    const transcript = emptyTranscript(body.topic);
    if (flow.c1) transcript.quote = pickQuote(ctx.mod.content);
    const { data: r, error } = await ctx.admin.rpc('web_start_speaking',
      { p_user_id: ctx.user.id, p_attempt_id: ctx.attempt.id, p_transcript: transcript });
    if (error) return reply(500, { error: 'start_failed' }, cors);
    if (r === 'quota') {
      const { data: limit } = await ctx.admin.rpc('web_usage_limit', { p_user_id: ctx.user.id, p_kind: 'speaking_sessions' });
      const { data: resetsAt } = await ctx.admin.rpc('web_quota_resets_at');
      return reply(429, { error: 'quota_exceeded', limit, resets_at: resetsAt }, cors);
    }
    if (r === 'not_found') return reply(409, { error: 'already_submitted' }, cors);
    if (r === 'already') {
      const { data: a } = await ctx.admin.from('web_attempts').select('transcript').eq('id', ctx.attempt.id).maybeSingle();
      return reply(200, { started: true, transcript: a?.transcript ?? transcript }, cors);
    }
    return reply(200, { started: true, transcript }, cors);
  }

  const stage = String(body.stage ?? '');
  const known = anyStage(stage);
  if (!known || known.who === 'A') return reply(400, { error: 'unknown_stage' }, cors);
  const ctx = await sprechenContext(req, body.attempt_id, cors, { solutions: true });
  if (ctx instanceof Response) return ctx;
  const { telc, c1 } = flowOf(ctx.mod.content);
  const S = flowOf(ctx.mod.content).STAGE[stage];
  if (!S || S.who === 'A') return reply(400, { error: 'unknown_stage' }, cors);
  const transcript = ctx.attempt.transcript;
  const notReady = c1 ? telcC1StageReady(stage, transcript) : telc ? telcStageReady(stage, transcript) : stageReady(stage, transcript);
  if (notReady) return reply(409, { error: notReady }, cors);

  // Asked again (reload) after the user turn it answers: same answer, no new call.
  const existing = transcript.turns?.[stage];
  const need = Object.values(transcript.turns ?? {}) as { at: string }[];
  const latestUser = Math.max(...need.filter((t) => (t as unknown as { who: string }).who === 'A').map((t) => Date.parse(t.at)));
  if (existing && Date.parse(existing.at) >= latestUser) {
    return reply(200, { say: existing.text, endsWithQuestion: /\?\s*$/.test(existing.text), userStance: existing.userStance ?? 'unklar', fallback: Boolean(existing.fallback), repeated: true }, cors);
  }

  const input = { content: ctx.mod.content, solutions: ctx.solutions, transcript };
  let result;
  let usage = null;
  let error: string | null = null;
  const fallback = () => (c1 ? telcC1Fallback(stage, input) : telc ? telcFallback(stage, input) : fallbackReply(stage, input));
  const fixed = telc && !c1 ? telcFixedReply(stage, ctx.solutions) : null;
  const lastUser = c1 ? telcC1LastUserText(stage, transcript) : telc ? telcLastUserText(stage, transcript) : lastUserText(stage, transcript);
  if (fixed) {
    // Written in the module (telc Kennenlernen introduction): said as it is.
    result = fixed;
  } else if (body.fallback === true) {
    result = fallback();
  } else if (notGerman(lastUser)) {
    // Clearly not German: the fixed request, without a model call.
    result = { say: NOT_GERMAN, userStance: 'unklar', coveredStichpunkte: [], endsWithQuestion: true, fallback: false };
  } else {
    try {
      const { messages } = c1 ? buildTelcC1Messages(stage, input) : telc ? buildTelcMessages(stage, input) : buildMessages(stage, input);
      const r = await callModel(messages);
      usage = r.usage;
      result = { ...parseReply(r.content, stage), fallback: false };
    } catch (e) {
      error = (e as Error).name === 'AbortError' ? 'timeout' : String((e as Error).message).slice(0, 80);
      result = fallback();
    }
  }
  const next = c1 ? applyTelcC1Reply(transcript, stage, result, ctx.solutions, ctx.mod.content)
    : telc ? applyTelcReply(transcript, stage, result, ctx.solutions, ctx.mod.content) : applyReply(transcript, stage, result, ctx.solutions);
  if (usage) next.turns[stage].usage = { p: usage.prompt_tokens ?? 0, c: usage.completion_tokens ?? 0 };
  if (error) next.turns[stage].error = error;
  if (!(await saveTranscript(ctx, next))) return reply(409, { error: 'already_submitted' }, cors);
  return reply(200, {
    say: result.say, endsWithQuestion: result.endsWithQuestion, userStance: result.userStance,
    fallback: Boolean(result.fallback),
  }, cors);
});
