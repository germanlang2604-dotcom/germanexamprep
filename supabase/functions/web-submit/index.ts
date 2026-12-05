// web-submit: scores an exam attempt on the server.
//
// POST { attempt_id, answers? } with the user's access token.
// - The attempt must belong to the caller and still be in progress
//   (a scored attempt cannot be submitted again).
// - The caller must pass the launch gate and have access to the module.
// - Time: if the attempt is past started_at + duration + 2 min, the answers
//   sent with the request are ignored and the saved answers are scored.
//   Lesen: 65 minutes. Hören has no module timer; its content sets a cap of
//   60 minutes (about 40 minutes of audio, reading and pauses, plus room for
//   restarting one Teil after a reload).
// - Hören: answers of finished Teile (before progress.teil) come from the
//   saved attempt, not from the request (the database keeps them fixed too).
// - Answers come from web_solutions, which only the service role can read.
// Returns the score, Prädikat, passed and the right answers per Teil. The
// right answers and the evidence are never returned or stored on the
// attempt (as in the real exam).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { cleanAnswers, isOverdue, keepFinishedTeile, scoreLesen } from './scoring.js';

const ALLOWED_ORIGINS = ['https://germanexamprep.org'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function corsHeaders(origin: string | null): Record<string, string> | null {
  if (!origin) return {};
  if (!ALLOWED_ORIGINS.includes(origin) && !LOCAL_ORIGIN.test(origin)) return null;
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

  let body: { attempt_id?: string; answers?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_json' }, cors);
  }
  if (typeof body.attempt_id !== 'string') return reply(400, { error: 'attempt_id_required' }, cors);

  const { data: attempt } = await admin
    .from('web_attempts')
    .select('id, user_id, module_id, started_at, status, answers, progress')
    .eq('id', body.attempt_id)
    .maybeSingle();
  // Someone else's attempt looks the same as a missing one.
  if (!attempt || attempt.user_id !== user.id) return reply(404, { error: 'attempt_not_found' }, cors);
  if (attempt.status !== 'in_progress') return reply(409, { error: 'already_submitted' }, cors);

  const { data: mod } = await admin
    .from('web_exam_modules')
    .select('id, provider, level, module, is_free, published, content')
    .eq('id', attempt.module_id)
    .single();
  const { data: gate } = await admin.rpc('web_access_for', { p_user_id: user.id });
  const { data: hasAccess } = await admin.rpc('web_has_access', {
    p_user_id: user.id, p_provider: mod?.provider, p_level: mod?.level,
  });
  if (!mod || !mod.published || gate?.allowed !== true || !(mod.is_free || hasAccess === true)) {
    return reply(403, { error: 'no_access' }, cors);
  }
  if (mod.module !== 'lesen' && mod.module !== 'hoeren') return reply(400, { error: 'module_not_supported_yet' }, cors);

  const { data: sol } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
  if (!sol) return reply(500, { error: 'solutions_missing' }, cors);
  const solutions = sol.solutions;

  const duration = Number(mod.content?.durationMinutes ?? 65);
  const overdue = isOverdue(attempt.started_at, duration);
  const ids = Object.keys(solutions.answers);
  const savedAnswers = cleanAnswers(attempt.answers, ids);
  let answers = overdue || body.answers == null ? savedAnswers : cleanAnswers(body.answers, ids);
  if (mod.module === 'hoeren') {
    answers = keepFinishedTeile(answers, savedAnswers, mod.content?.itemTeil, Number(attempt.progress?.teil ?? 1));
  }

  const result = scoreLesen({ answers, solutions });
  const { data: saved } = await admin
    .from('web_attempts')
    .update({
      answers: result.answers,
      raw_score: result.raw,
      score: result.score,
      criteria: { ...result.criteria, overdue },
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
