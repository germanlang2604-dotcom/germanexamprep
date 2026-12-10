// "Manage Subscription": the customer portal of the provider of the
// signed-in user's newest subscription (Creem or Paddle): change payment
// method, cancel, invoices.
// Secrets: Creem CREEM_API_KEY, CREEM_ENV; Paddle WEB_PADDLE_API_KEY,
// WEB_PADDLE_API_BASE.
import { adminClient, corsHeaders, reply } from '../_shared/web.ts';
import { apiBase } from '../_shared/creem.js';

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('origin'));
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);

  const admin = adminClient();
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = userData?.user;
  if (!user) return reply(401, { error: 'not_signed_in' }, cors);

  const { data: sub } = await admin
    .from('web_subscriptions')
    .select('provider, creem_customer_id, paddle_customer_id, paddle_subscription_id')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!sub || (sub.provider === 'creem' ? !sub.creem_customer_id : !sub.paddle_customer_id)) {
    return reply(404, { error: 'no_subscription' }, cors);
  }

  if (sub.provider === 'creem') {
    const key = Deno.env.get('CREEM_API_KEY');
    if (!key) return reply(503, { error: 'portal_not_configured' }, cors);
    const r = await fetch(`${apiBase(Deno.env.get('CREEM_ENV'))}/v1/customers/billing`, {
      method: 'POST',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: sub.creem_customer_id }),
    });
    const j = await r.json().catch(() => null);
    const url = j?.customer_portal_link;
    if (!r.ok || typeof url !== 'string' || !url.startsWith('https://')) return reply(502, { error: 'portal_failed' }, cors);
    return reply(200, { url }, cors);
  }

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
