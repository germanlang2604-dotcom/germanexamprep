// "Manage Subscription": a Paddle customer portal session for the signed-in
// user's subscription (change plan, payment method, cancel, invoices).
// Secrets: WEB_PADDLE_API_KEY (server-side API key), WEB_PADDLE_API_BASE
// (https://sandbox-api.paddle.com or https://api.paddle.com).
import { createClient } from 'npm:@supabase/supabase-js@2';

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
const reply = (status: number, body: unknown, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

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

  const { data: sub } = await admin
    .from('web_subscriptions')
    .select('paddle_customer_id, paddle_subscription_id')
    .eq('user_id', user.id)
    .not('paddle_customer_id', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!sub) return reply(404, { error: 'no_subscription' }, cors);

  const key = Deno.env.get('WEB_PADDLE_API_KEY');
  if (!key) return reply(503, { error: 'portal_not_configured' }, cors);
  const base = Deno.env.get('WEB_PADDLE_API_BASE') ?? 'https://sandbox-api.paddle.com';
  const r = await fetch(`${base}/customers/${encodeURIComponent(sub.paddle_customer_id)}/portal-sessions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription_ids: [sub.paddle_subscription_id] }),
  });
  const j = await r.json().catch(() => null);
  const url = j?.data?.urls?.general?.overview;
  if (!r.ok || typeof url !== 'string') return reply(502, { error: 'portal_failed' }, cors);
  return reply(200, { url }, cors);
});
