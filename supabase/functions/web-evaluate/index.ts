// web-evaluate: AI evaluation of a Schreiben or Sprechen attempt. Called only by
// web-submit (and the calibration script) with the service role key; not
// reachable by users. Answers 202 at once and evaluates in the background:
// the attempt goes from "submitted" to "scored" (or keeps "submitted" with
// criteria.evaluationError and the quota unit is given back).
//
// POST { attempt_id }                      evaluate and store (Schreiben)
// POST { attempt_id, snippets }            Sprechen: transcript + up to 3 WAV
//                                          snippets for Aussprache (not stored)
// POST { calibrate: { content, solutions, texts } }   evaluate, return the result (nothing stored)
// POST { probe: 'models' } / { probeAudio }           diagnostics (service only)
//
// Model: the same as the mobile app's evaluate function (OPENAI_API_KEY,
// gpt-6-luna, reasoning off, JSON answers); Aussprache: gpt-audio-1.5.
// Scores are computed by code. Sprechen takes no evaluation quota (the
// speaking session was counted when it started).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { evaluateSchreiben, MODEL } from './grader.js';
import { AUDIO_MODEL, evaluateSprechen } from './sprechen_grader.js';
import { evaluateTelcSchreiben } from './telc_schreiben.js';
import { evaluateTelcC1Schreiben } from './telc_c1_schreiben.js';
import { evaluateTelcSprechen } from './telc_sprechen.js';
import { evaluateTelcC1Sprechen } from './telc_c1_sprechen.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const OPENAI_KEY = Deno.env.get('OPENAI_API_KEY')!;

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * The caller must hold a service role key: the function's own (constant-time
 * comparison), or another form of it (legacy JWT or secret key), which is
 * accepted only if it can read web_solutions — a table no user can read.
 */
async function isService(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  if (token.length === SERVICE_KEY.length) {
    let diff = 0;
    for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ SERVICE_KEY.charCodeAt(i);
    if (diff === 0) return true;
  }
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/web_solutions?select=module_id&limit=1`, {
    headers: { apikey: token, Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!r || r.status !== 200) return false;
  const rows = await r.json().catch(() => null);
  return Array.isArray(rows) && rows.length === 1;
}

async function callModel(messages: unknown[]) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({ model: MODEL, reasoning_effort: 'none', response_format: { type: 'json_object' }, messages }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return { content: d.choices?.[0]?.message?.content ?? '', usage: d.usage ?? null };
  } finally {
    clearTimeout(timer);
  }
}

/** Aussprache: an audio-input chat model (the snippets are sent once, never stored). */
async function callAudio(messages: unknown[]) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({ model: AUDIO_MODEL, modalities: ['text'], messages }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return { content: d.choices?.[0]?.message?.content ?? '', usage: d.usage ?? null };
  } finally {
    clearTimeout(timer);
  }
}

/** At most 3 snippets of base64 WAV (about 20 s at 16 kHz each). */
function cleanSnippets(v: unknown) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 3).filter((x) => x && typeof x.wav === 'string' && x.wav.length > 1000 && x.wav.length < 1_400_000
    && /^[A-Za-z0-9+/=]+$/.test(x.wav.slice(0, 200)))
    .map((x) => ({ label: String(x.label ?? '').slice(0, 40), wav: x.wav as string }));
}

type Usage = { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { audio_tokens?: number } } | null;
function usageSummary(log: { usage: Usage[]; audio?: Usage[]; calls: number; repairs: unknown[]; discarded: number }) {
  const sum = (list: Usage[], k: 'prompt_tokens' | 'completion_tokens') => list.reduce((s, u) => s + (u?.[k] ?? 0), 0);
  return { model: MODEL, calls: log.calls, repairs: log.repairs.length, discarded: log.discarded,
    prompt_tokens: sum(log.usage, 'prompt_tokens'), completion_tokens: sum(log.usage, 'completion_tokens'),
    ...(log.audio?.length ? { audio: { model: AUDIO_MODEL, calls: log.audio.length, prompt_tokens: sum(log.audio, 'prompt_tokens'),
      audio_tokens: log.audio.reduce((s, u) => s + (u?.prompt_tokens_details?.audio_tokens ?? 0), 0), completion_tokens: sum(log.audio, 'completion_tokens') } } : {}) };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!(await isService(req))) return reply(401, { error: 'not_allowed' });
  let body: { attempt_id?: string; snippets?: unknown; calibrate?: { content: unknown; solutions: unknown; texts: Record<string, string>; choice?: string } };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' });
  }

  // Service-only diagnostics: which models the key can use, and one audio-input call.
  if ((body as { probe?: string }).probe === 'models') {
    const r = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${OPENAI_KEY}` } });
    const d = await r.json();
    return reply(r.status, { ids: (d.data ?? []).map((m: { id: string }) => m.id).sort() });
  }
  const pa = (body as { probeAudio?: { model: string; body: Record<string, unknown> } }).probeAudio;
  if (pa) {
    const t0 = Date.now();
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_KEY}` },
      body: JSON.stringify({ model: pa.model, ...pa.body }),
    });
    const d = await r.json();
    return reply(200, { status: r.status, ms: Date.now() - t0, content: d.choices?.[0]?.message?.content ?? null, usage: d.usage ?? null, error: d.error ?? null });
  }

  if (body.calibrate) {
    try {
      // deno-lint-ignore no-explicit-any
      const c = body.calibrate.content as any;
      const r = c?.provider === 'telc'
        ? await (c?.level === 'c1' ? evaluateTelcC1Schreiben : evaluateTelcSchreiben)({ ...body.calibrate, callModel })
        : await evaluateSchreiben({ ...body.calibrate, callModel });
      return reply(200, { ...r, usage: usageSummary(r.log) });
    } catch (e) {
      return reply(500, { error: String((e as Error).message) });
    }
  }

  if (typeof body.attempt_id !== 'string') return reply(400, { error: 'attempt_id_required' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: attempt } = await admin.from('web_attempts')
    .select('id, user_id, module_id, status, texts, transcript, answers').eq('id', body.attempt_id).maybeSingle();
  if (!attempt) return reply(404, { error: 'attempt_not_found' });
  if (attempt.status !== 'submitted') return reply(409, { error: 'not_waiting_for_evaluation' });
  const { data: mod } = await admin.from('web_exam_modules').select('id, module, content').eq('id', attempt.module_id).single();
  if (!mod || (mod.module !== 'schreiben' && mod.module !== 'sprechen')) return reply(400, { error: 'module_not_supported' });
  if (mod.module === 'sprechen') {
    const snippets = cleanSnippets(body.snippets);
    const runSprechen = async () => {
      try {
        const input = { content: mod.content, transcript: attempt.transcript ?? {}, snippets, callModel, callAudio };
        let r;
        if (mod.content?.provider === 'telc' && mod.content?.level === 'c1') {
          // Teil 1B is judged against what the partner really presented.
          const { data: sol } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
          r = await evaluateTelcC1Sprechen({ ...input, partnerPresentation: sol?.solutions?.partner?.presentation ?? null });
        } else {
          r = mod.content?.provider === 'telc' ? await evaluateTelcSprechen(input) : await evaluateSprechen(input);
        }
        await admin.from('web_attempts').update({
          status: 'scored', score: r.score, raw_score: r.criteria.evaluations.reduce((s: number, x: number) => s + x, 0) / r.criteria.evaluations.length,
          criteria: { ...r.criteria, usage: usageSummary(r.log) }, feedback: r.feedback,
        }).eq('id', attempt.id).eq('status', 'submitted');
      } catch (e) {
        await admin.from('web_attempts').update({
          criteria: { evaluationError: String((e as Error).message).slice(0, 200), at: new Date().toISOString() },
        }).eq('id', attempt.id).eq('status', 'submitted');
      }
    };
    EdgeRuntime.waitUntil(runSprechen());
    return reply(202, { accepted: true });
  }
  const { data: sol } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
  if (!sol) return reply(500, { error: 'solutions_missing' });

  const run = async () => {
    try {
      // telc: one text on the task the candidate chose (answers.task: B2 "A"/"B", C1 "1"/"2").
      const telcEval = mod.content?.level === 'c1' ? evaluateTelcC1Schreiben : evaluateTelcSchreiben;
      const r = mod.content?.provider === 'telc'
        ? await telcEval({ content: mod.content, solutions: sol.solutions, texts: attempt.texts ?? {}, choice: attempt.answers?.task, callModel })
        : await evaluateSchreiben({ content: mod.content, solutions: sol.solutions, texts: attempt.texts ?? {}, callModel });
      await admin.from('web_attempts').update({
        status: 'scored', score: r.score, raw_score: r.criteria.evaluations.reduce((s: number, x: number) => s + x, 0) / r.criteria.evaluations.length,
        criteria: { ...r.criteria, usage: usageSummary(r.log) }, feedback: r.feedback,
      }).eq('id', attempt.id).eq('status', 'submitted');
    } catch (e) {
      await admin.from('web_attempts').update({
        criteria: { evaluationError: String((e as Error).message).slice(0, 200), at: new Date().toISOString() },
      }).eq('id', attempt.id).eq('status', 'submitted');
      await admin.rpc('web_give_back_usage', { p_user_id: attempt.user_id, p_kind: 'evaluations' });
    }
  };
  EdgeRuntime.waitUntil(run());
  return reply(202, { accepted: true });
});
