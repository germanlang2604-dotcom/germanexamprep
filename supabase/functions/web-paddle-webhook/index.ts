// Paddle Billing webhook (notification destination). Paddle calls it for
// subscription.* and transaction.completed. The request must carry a valid
// Paddle-Signature (HMAC with WEB_PADDLE_WEBHOOK_SECRET); every event is
// handled once (web_webhook_events), and an older event never overwrites a
// newer state (web_subscriptions.last_event_at). Access and the Sprechen
// limits follow from web_subscriptions (web_has_access, web_plan_for); the
// app never grants access itself.
// Secrets: WEB_PADDLE_WEBHOOK_SECRET, WEB_PADDLE_PRICE_WEEKLY, WEB_PADDLE_PRICE_MONTHLY.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SUBSCRIPTION_EVENTS, subscriptionRow, userIdFrom, verifySignature } from './paddle.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const raw = await req.text();
  const signed = await verifySignature(raw, req.headers.get('paddle-signature'), Deno.env.get('WEB_PADDLE_WEBHOOK_SECRET') ?? '');
  if (!signed) return json(401, { error: 'bad_signature' });

  let event: { event_id?: string; event_type?: string; occurred_at?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(raw);
  } catch {
    return json(400, { error: 'bad_json' });
  }
  const id = event.event_id;
  const type = event.event_type;
  if (typeof id !== 'string' || typeof type !== 'string') return json(400, { error: 'bad_event' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: seen } = await admin.from('web_webhook_events').select('event_id').eq('event_id', id).maybeSingle();
  if (seen) return json(200, { ok: true, duplicate: true });

  let note: string | undefined;
  if (SUBSCRIPTION_EVENTS.has(type)) {
    const d = (event.data ?? {}) as { id?: string; custom_data?: { user_id?: string } };
    if (typeof d.id !== 'string') return json(400, { error: 'bad_subscription' });
    const { data: existing } = await admin.from('web_subscriptions').select('*').eq('paddle_subscription_id', d.id).maybeSingle();
    const userId = existing?.user_id ?? userIdFrom(d);
    const { data: u } = userId ? await admin.auth.admin.getUserById(userId) : { data: { user: null } };
    if (!u?.user) {
      // Not bought through the web app (no user id): nothing to open.
      note = 'no_user';
    } else {
      const { data: grace } = await admin.from('web_config').select('value').eq('key', 'past_due_grace_days').maybeSingle();
      const row = subscriptionRow(event, existing, {
        prices: { weekly: Deno.env.get('WEB_PADDLE_PRICE_WEEKLY'), monthly: Deno.env.get('WEB_PADDLE_PRICE_MONTHLY') },
        graceDays: Number(grace?.value ?? 7),
      });
      if (row) {
        const { error } = await admin.from('web_subscriptions').upsert({ user_id: u.user.id, ...row }, { onConflict: 'paddle_subscription_id' });
        if (error) return json(500, { error: 'db' }); // Paddle retries
      } else {
        note = 'older_event';
      }
    }
  }
  // transaction.completed and other events: recorded only (the subscription
  // events carry the state).
  await admin.from('web_webhook_events').insert({ event_id: id, type });
  return json(200, { ok: true, ...(note ? { note } : {}) });
});
