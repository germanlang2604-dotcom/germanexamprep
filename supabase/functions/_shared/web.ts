// Shared by the Sprechen Edge Functions (web-partner, web-transcribe,
// web-tts): CORS for the site, the signed-in user, and the user's Sprechen
// attempt with its module (and solutions when asked).
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALLOWED_ORIGINS = ['https://germanexamprep.org'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function corsHeaders(origin: string | null): Record<string, string> | null {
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

export function reply(status: number, body: unknown, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

export function adminClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The AI parts of a Sprechen attempt stop this long after the attempt started. */
export const SESSION_LIMIT_MIN = 90;

// deno-lint-ignore no-explicit-any
export type Ctx = { admin: any; user: { id: string }; attempt: any; mod: any; solutions: any };

/**
 * Loads the caller's Sprechen attempt (in progress, within the time limit)
 * and checks access like web-submit. Returns a Response on any refusal.
 */
export async function sprechenContext(req: Request, attemptId: unknown, cors: Record<string, string>,
  { solutions = false } = {}): Promise<Ctx | Response> {
  const admin = adminClient();
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = userData?.user;
  if (!user) return reply(401, { error: 'not_signed_in' }, cors);
  if (typeof attemptId !== 'string') return reply(400, { error: 'attempt_id_required' }, cors);
  const { data: attempt } = await admin.from('web_attempts')
    .select('id, user_id, module_id, started_at, status, transcript').eq('id', attemptId).maybeSingle();
  if (!attempt || attempt.user_id !== user.id) return reply(404, { error: 'attempt_not_found' }, cors);
  if (attempt.status !== 'in_progress') return reply(409, { error: 'already_submitted' }, cors);
  if (Date.now() - new Date(attempt.started_at).getTime() > SESSION_LIMIT_MIN * 60_000) {
    return reply(409, { error: 'time_over' }, cors);
  }
  const { data: mod } = await admin.from('web_exam_modules')
    .select('id, provider, level, module, is_free, published, content').eq('id', attempt.module_id).single();
  if (!mod || mod.module !== 'sprechen') return reply(400, { error: 'not_sprechen' }, cors);
  const [{ data: gate }, { data: hasAccess }] = await Promise.all([
    admin.rpc('web_access_for', { p_user_id: user.id }),
    admin.rpc('web_has_access', { p_user_id: user.id, p_provider: mod.provider, p_level: mod.level }),
  ]);
  if (!mod.published || gate?.allowed !== true || !(mod.is_free || hasAccess === true)) {
    return reply(403, { error: 'no_access' }, cors);
  }
  let sol = null;
  if (solutions) {
    const { data } = await admin.from('web_solutions').select('solutions').eq('module_id', mod.id).single();
    if (!data) return reply(500, { error: 'solutions_missing' }, cors);
    sol = data.solutions;
  }
  return { admin, user, attempt, mod, solutions: sol };
}

/** Saves the transcript only while the attempt is still in progress. */
// deno-lint-ignore no-explicit-any
export async function saveTranscript(ctx: Ctx, transcript: any) {
  const { data } = await ctx.admin.from('web_attempts').update({ transcript })
    .eq('id', ctx.attempt.id).eq('status', 'in_progress').select('id').maybeSingle();
  return Boolean(data);
}
