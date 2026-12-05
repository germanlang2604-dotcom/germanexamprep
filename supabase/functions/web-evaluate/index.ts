// web-evaluate: AI evaluation of a Schreiben attempt. Called only by
// web-submit (and the calibration script) with the service role key; not
// reachable by users. Answers 202 at once and evaluates in the background:
// the attempt goes from "submitted" to "scored" (or keeps "submitted" with
// criteria.evaluationError and the quota unit is given back).
//
// POST { attempt_id }                      evaluate and store
// POST { calibrate: { content, solutions, texts } }   evaluate, return the result (nothing stored)
//
// Model: the same as the mobile app's evaluate function (OPENAI_API_KEY,
// gpt-6-luna, reasoning off, JSON answers). Scores are computed by code.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { evaluateSchreiben, MODEL } from './grader.js';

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

function usageSummary(log: { usage: ({ prompt_tokens?: number; completion_tokens?: number } | null)[]; calls: number; repairs: unknown[]; discarded: number }) {
  const sum = (k: 'prompt_tokens' | 'completion_tokens') => log.usage.reduce((s, u) => s + (u?.[k] ?? 0), 0);
  return { model: MODEL, calls: log.calls, repairs: log.repairs.length, discarded: log.discarded,
    prompt_tokens: sum('prompt_tokens'), completion_tokens: sum('completion_tokens') };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
  if (!(await isService(req))) return reply(401, { error: 'not_allowed' });
  let body: { attempt_id?: string; calibrate?: { content: unknown; solutions: unknown; texts: Record<string, string> } };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' });
  }

  if (body.calibrate) {
    try {
      const r = await evaluateSchreiben({ ...body.calibrate, callModel });
      return reply(200, { ...r, usage: usageSummary(r.log) });
    } catch (e) {
      return reply(500, { error: String((e as Error).message) });
    }
  }

  if (typeof body.attempt_id !== 'string') return reply(400, { error: 'attempt_id_required' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: attempt } = await admin.from('web_attempts')
    .select('id, user_id, module_id, status, texts').eq('id', body.attempt_id).maybeSingle();
  if (!attempt) return reply(404, { error: 'attempt_not_found' });
  if (attempt.status !== 'submitted') return reply(409, { error: 'not_waiting_for_evaluation' });
  const { data: mod } = await admin.from('web_exam_modules').select('id, module, content').eq('id', attempt.module_id).single();
  if (!mod || mod.module !== 'schreiben') return reply(400, { error: 'module_not_supported' });
  const { data: sol } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
  if (!sol) return reply(500, { error: 'solutions_missing' });

  const run = async () => {
    try {
      const r = await evaluateSchreiben({ content: mod.content, solutions: sol.solutions, texts: attempt.texts ?? {}, callModel });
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
