// "Buy a pass": starts the checkout of a web pass for the signed-in user
// with the payment provider chosen in web_config 'payment_provider'.
// POST { plan: 'weekly' | 'monthly', currency?: 'usd' | 'eur' }
// ('weekly': 7-day pass, 'monthly': 30-day pass, one payment, no renewal)
// - creem: creates a Creem checkout (the user's id in its metadata, the
//   user's email prefilled, back to /app/pricing?checkout=done) and answers
//   { provider: 'creem', url }; the app opens the url.
// - paddle: answers { provider: 'paddle' }; the app opens Paddle's overlay
//   checkout as before.
// Access is opened only by the provider's webhook. A user with a running
// pass may buy another one (it adds time); 409 already_subscribed when the
// user has access another way (a subscription or a manual grant).
// Secrets (Creem): CREEM_API_KEY, CREEM_ENV ('test' or 'live'),
// CREEM_PASS_WEEK, CREEM_PASS_MONTH (US dollars) and, optionally,
// CREEM_PASS_WEEK_EUR, CREEM_PASS_MONTH_EUR (euros: the app sends currency
// 'eur' for visitors in Europe).
import { adminClient, corsHeaders, reply } from '../_shared/web.ts';
import { apiBase, checkoutBody, productFor } from '../_shared/creem.js';

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin);
  if (cors === null) return new Response('origin not allowed', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' }, cors);

  const admin = adminClient();
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: { user: null } };
  const user = userData?.user;
  if (!user) return reply(401, { error: 'not_signed_in' }, cors);

  let body: { plan?: unknown; currency?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // no body
  }
  const plan = body.plan === 'monthly' ? 'monthly' : body.plan === 'weekly' ? 'weekly' : null;
  if (!plan) return reply(400, { error: 'plan_required' }, cors);
  const currency = body.currency === 'eur' ? 'eur' : 'usd';

  const { data: gate } = await admin.rpc('web_access_for', { p_user_id: user.id });
  if (gate?.allowed !== true) return reply(403, { error: 'not_allowed' }, cors);
  const { data: current } = await admin.rpc('web_plan_for', { p_user_id: user.id });
  if (current) {
    const { count } = await admin.from('web_passes').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).is('revoked_at', null).gt('ends_at', new Date().toISOString());
    if (!count) return reply(409, { error: 'already_subscribed', plan: current }, cors);
  }

  const { data: cfg } = await admin.from('web_config').select('value').eq('key', 'payment_provider').maybeSingle();
  const provider = cfg?.value === 'paddle' ? 'paddle' : 'creem';
  // Funnel measurement (web_events, no personal data): never blocks the checkout.
  const tracked = () => admin.from('web_events').insert({ event: 'checkout_start', user_id: user.id, props: { provider, plan, currency } })
    .then(() => {}, () => {});
  if (provider === 'paddle') { await tracked(); return reply(200, { provider }, cors); }

  const key = Deno.env.get('CREEM_API_KEY');
  const productId = productFor(plan, currency, (k: string) => Deno.env.get(k));
  if (!key || !productId) return reply(503, { error: 'checkout_not_configured' }, cors);
  const r = await fetch(`${apiBase(Deno.env.get('CREEM_ENV'))}/v1/checkouts`, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(checkoutBody({
      productId, userId: user.id, email: user.email ?? '', plan, origin, requestId: `web_${user.id}_${Date.now()}`,
    })),
  });
  const j = await r.json().catch(() => null);
  const url = j?.checkout_url;
  if (!r.ok || typeof url !== 'string' || !url.startsWith('https://')) {
    return reply(502, { error: 'checkout_failed', status: r.status }, cors);
  }
  await tracked();
  return reply(200, { provider, url }, cors);
});
