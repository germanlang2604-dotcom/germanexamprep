// web-submit: scores an exam attempt on the server.
//
// POST { attempt_id, answers? } with the user's access token.
// - The attempt must belong to the caller and still be in progress
//   (a scored attempt cannot be submitted again).
// - The caller must pass the launch gate and have access to the module.
// - Time: if the attempt is past started_at + duration + 2 min, the answers
//   sent with the request are ignored and the saved answers are scored.
//   Lesen: 65 minutes; Hören: 40 minutes (the module time, as in the mobile
//   app). Hören answers of every Teil come from the request (they may change
//   at any time, as in the mobile app).
// - Answers come from web_solutions, which only the service role can read.
// - Schreiben: the texts are saved, one evaluation is taken from the daily
//   quota (web_usage), the attempt becomes "submitted" and web-evaluate
//   scores it in the background (answer 202; the result page waits).
//   With today's evaluations used up (no plan: 2 a day) the texts are kept
//   as a handed-in attempt with evaluationError 'quota_exceeded' (answer
//   429 with limit, resets_at, plan). { retry: true } starts a failed or
//   quota-held evaluation again.
// - Sprechen: { attempt_id, snippets } (up to 3 short WAV snippets for
//   Aussprache, passed on and never stored). The transcript was stored turn
//   by turn by web-transcribe / web-partner; the attempt becomes "submitted"
//   and web-evaluate scores it in the background. No evaluation quota (the
//   speaking session was counted at its start). A retry has no snippets:
//   Aussprache is then estimated.
// - telc C1 Hören Teil 3 notes: scored 2/1/0 (notes.js); open cases go to
//   one model request (OPENAI_API_KEY), without an answer a key-point
//   estimate decides.
// Returns the score, Prädikat, passed and the right answers per Teil. The
// right answers and the evidence are never returned or stored on the
// attempt (as in the real exam).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cleanAnswers, freeTextIds, isOverdue, notesIds, scoreLesen } from './scoring.js';
import { gradeNotes, NOTES_MODEL } from './notes.js';
import { capText, limitsFor } from '../_shared/schreiben_limits.js';

const ALLOWED_ORIGINS = ['https://germanexamprep.org'];

function corsHeaders(origin: string | null): Record<string, string> | null {
  if (!origin) return {};
  if (!ALLOWED_ORIGINS.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function reply(status: number, body: unknown, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = userData?.user;
  if (!user) return reply(401, { error: 'not_signed_in' }, cors);

  let body: { attempt_id?: string; answers?: Record<string, unknown>; texts?: Record<string, unknown>; retry?: boolean; snippets?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' }, cors);
  }
  if (typeof body.attempt_id !== 'string') return reply(400, { error: 'attempt_id_required' }, cors);

  const { data: attempt } = await admin
    .from('web_attempts')
    .select('id, user_id, module_id, started_at, status, answers, progress, texts, criteria')
    .eq('id', body.attempt_id)
    .maybeSingle();
  // Someone else's attempt looks the same as a missing one.
  if (!attempt || attempt.user_id !== user.id) return reply(404, { error: 'attempt_not_found' }, cors);
  // Schreiben: a failed evaluation can be started again.
  const retrying = body.retry === true && attempt.status === 'submitted' && attempt.criteria?.evaluationError;
  if (attempt.status !== 'in_progress' && !retrying) return reply(409, { error: 'already_submitted' }, cors);

  const { data: mod } = await admin
    .from('web_exam_modules')
    .select('id, provider, level, module, is_free, published, content')
    .eq('id', attempt.module_id)
    .single();
  const { data: gate } = await admin.rpc('web_access_for', { p_user_id: user.id });
  const { data: hasAccess } = await admin.rpc('web_has_access', {
    p_user_id: user.id, p_provider: mod?.provider, p_level: mod?.level,
  });
  // Not published yet: testers only (tester preview).
  if (!mod || !(mod.published || gate?.tester === true) || gate?.allowed !== true || !(mod.is_free || hasAccess === true)) {
    return reply(403, { error: 'no_access' }, cors);
  }
  if (mod.module === 'schreiben') return submitSchreiben(admin, user.id, attempt, mod, body, cors, Boolean(retrying));
  if (mod.module === 'sprechen') return submitSprechen(admin, attempt, body, cors, Boolean(retrying));
  // Lesen, Hören and the telc Sprachbausteine: answer keys, scored here.
  if (!['lesen', 'hoeren', 'sprachbausteine'].includes(mod.module)) return reply(400, { error: 'module_not_supported_yet' }, cors);

  const { data: sol } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
  if (!sol) return reply(500, { error: 'solutions_missing' }, cors);
  const solutions = sol.solutions;

  const duration = Number(mod.content?.durationMinutes ?? 65);
  const overdue = isOverdue(attempt.started_at, duration);
  const ids = Object.keys(solutions.answers);
  const free = freeTextIds(solutions);
  const notes = notesIds(solutions);
  const savedAnswers = cleanAnswers(attempt.answers, ids, free, notes);
  const answers = overdue || body.answers == null ? savedAnswers : cleanAnswers(body.answers, ids, free, notes);

  const graded = notes.size ? await gradeNotes(answers, solutions, askModel) : null;
  const result = scoreLesen({ answers, solutions, notePoints: graded?.points ?? {} });
  const { data: saved } = await admin
    .from('web_attempts')
    .update({
      answers: result.answers,
      raw_score: result.raw,
      score: result.score,
      criteria: { ...result.criteria, overdue, ...(graded ? { notes: graded.points } : {}) },
      feedback: null,
      status: 'scored',
      submitted_at: new Date().toISOString(),
    })
    .eq('id', attempt.id)
    .eq('status', 'in_progress')
    .select('id, status, score, raw_score, criteria, started_at, submitted_at')
    .maybeSingle();
  // Lost a race with another submit of the same attempt.
  if (!saved) return reply(409, { error: 'already_submitted' }, cors);

  return reply(200, { attempt: saved, overdue }, cors);
});

/** One model request (JSON answer) for the telc C1 notes; throws on failure or after 25 s. */
async function askModel(messages: unknown[]): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}` },
      body: JSON.stringify({ model: NOTES_MODEL, reasoning_effort: 'none', response_format: { type: 'json_object' }, messages }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return d.choices?.[0]?.message?.content ?? '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Keeps the two Schreiben texts, each cut to its Teil's safety cap (words and
 * characters, _shared/schreiben_limits.js; the app stops typing there too).
 */
// deno-lint-ignore no-explicit-any
function cleanTexts(texts: unknown, content: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!texts || typeof texts !== 'object' || Array.isArray(texts)) return out;
  for (const k of ['1', '2']) {
    const v = (texts as Record<string, unknown>)[k];
    // deno-lint-ignore no-explicit-any
    const part = (content?.parts ?? []).find((p: any) => String(p.teil) === k);
    if (typeof v === 'string') out[k] = capText(v, limitsFor(content?.level, k, part)).text;
  }
  return out;
}

/**
 * Schreiben: saves the texts (after the time limit only the saved ones),
 * takes one evaluation from today's quota, marks the attempt "submitted"
 * and starts web-evaluate, which scores it in the background.
 */
async function submitSchreiben(
  // deno-lint-ignore no-explicit-any
  admin: any, userId: string, attempt: any, mod: any,
  body: { texts?: Record<string, unknown>; answers?: Record<string, unknown> }, cors: Record<string, string>, retrying: boolean,
) {
  const duration = Number(mod.content?.durationMinutes ?? 75);
  const overdue = isOverdue(attempt.started_at, duration);
  const texts = retrying || overdue || body.texts == null ? cleanTexts(attempt.texts, mod.content) : cleanTexts(body.texts, mod.content);
  // telc: the task the candidate chose (B2 "A"/"B", C1 Thema "1"/"2"), kept in answers.task.
  // deno-lint-ignore no-explicit-any
  const keys: string[] = (mod.content?.tasks ?? mod.content?.themes ?? []).map((t: any) => String(t.key));
  const pick = (v: unknown) => (typeof v === 'string' && keys.includes(v) ? v : null);
  const task = mod.content?.choice
    ? (retrying || overdue ? null : pick((body.answers as Record<string, unknown> | undefined)?.task)) ?? pick(attempt.answers?.task) ?? keys[0] ?? null
    : null;
  const chosen = task ? { answers: { task } } : {};

  const { data: ok } = await admin.rpc('web_take_usage', { p_user_id: userId, p_kind: 'evaluations' });
  if (ok !== true) {
    // Daily limit reached (no plan: 2 a day). The texts are kept as a handed-in
    // attempt waiting for its evaluation: leaving the exam does not delete
    // it, the result page can try again later ("retry"), and the next
    // Schreiben of this exam can take the texts over.
    const [{ data: limit }, { data: resetsAt }, { data: plan }] = await Promise.all([
      admin.rpc('web_usage_limit', { p_user_id: userId, p_kind: 'evaluations' }),
      admin.rpc('web_quota_resets_at'),
      admin.rpc('web_plan_for', { p_user_id: userId }),
    ]);
    const criteria = { evaluationError: 'quota_exceeded', limit, resetsAt, plan: plan ?? null, overdue };
    const from = retrying ? 'submitted' : 'in_progress';
    const { data: kept } = await admin.from('web_attempts')
      .update(retrying ? { criteria } : { texts, ...chosen, status: 'submitted', submitted_at: new Date().toISOString(), criteria, feedback: null })
      .eq('id', attempt.id).eq('status', from)
      .select('id, status, score, raw_score, criteria, started_at, submitted_at')
      .maybeSingle();
    return reply(429, { error: 'quota_exceeded', limit, resets_at: resetsAt, plan: plan ?? null, attempt: kept }, cors);
  }
  const from = retrying ? 'submitted' : 'in_progress';
  const { data: saved } = await admin.from('web_attempts')
    .update({ texts, ...(retrying ? {} : chosen), status: 'submitted', submitted_at: new Date().toISOString(), criteria: { overdue, pending: true }, feedback: null })
    .eq('id', attempt.id).eq('status', from)
    .select('id, status, score, raw_score, criteria, started_at, submitted_at')
    .maybeSingle();
  if (!saved) {
    await admin.rpc('web_give_back_usage', { p_user_id: userId, p_kind: 'evaluations' });
    return reply(409, { error: 'already_submitted' }, cors);
  }
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/web-evaluate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ attempt_id: attempt.id }),
  }).catch(() => null);
  if (!res || res.status !== 202) {
    await admin.from('web_attempts').update({ criteria: { evaluationError: 'evaluation_not_started', overdue } })
      .eq('id', attempt.id).eq('status', 'submitted');
    await admin.rpc('web_give_back_usage', { p_user_id: userId, p_kind: 'evaluations' });
    return reply(502, { error: 'evaluation_not_started', attempt: saved }, cors);
  }
  return reply(202, { attempt: saved, overdue, pending: true }, cors);
}

/**
 * Sprechen: marks the attempt "submitted" and starts web-evaluate with the
 * Aussprache snippets (sent on, not stored).
 */
async function submitSprechen(
  // deno-lint-ignore no-explicit-any
  admin: any, attempt: any, body: { snippets?: unknown }, cors: Record<string, string>, retrying: boolean,
) {
  const from = retrying ? 'submitted' : 'in_progress';
  const { data: saved } = await admin.from('web_attempts')
    .update({ status: 'submitted', submitted_at: new Date().toISOString(), criteria: { pending: true }, feedback: null })
    .eq('id', attempt.id).eq('status', from)
    .select('id, status, score, raw_score, criteria, started_at, submitted_at')
    .maybeSingle();
  if (!saved) return reply(409, { error: 'already_submitted' }, cors);
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/web-evaluate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ attempt_id: attempt.id, snippets: retrying ? [] : (Array.isArray(body.snippets) ? body.snippets.slice(0, 3) : []) }),
  }).catch(() => null);
  if (!res || res.status !== 202) {
    await admin.from('web_attempts').update({ criteria: { evaluationError: 'evaluation_not_started' } })
      .eq('id', attempt.id).eq('status', 'submitted');
    return reply(502, { error: 'evaluation_not_started', attempt: saved }, cors);
  }
  return reply(202, { attempt: saved, pending: true }, cors);
}
