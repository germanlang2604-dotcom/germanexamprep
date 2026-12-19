// Creem webhook (creem.io, Merchant of Record). Creem calls it for
// checkout.completed, subscription.* (active, paid, update, trialing,
// past_due, unpaid, paused, scheduled_cancel, canceled, expired),
// refund.created and dispute.created. The request must carry a valid
// creem-signature (HMAC-SHA256 of the raw body with CREEM_WEBHOOK_SECRET);
// every event is handled once (web_webhook_events), and an older event
// never overwrites a newer state (web_subscriptions.last_event_at). Access
// and the daily limits follow from web_subscriptions (web_has_access,
// web_plan_for); the app never grants access itself.
// Secrets: CREEM_WEBHOOK_SECRET, CREEM_PRODUCT_WEEKLY, CREEM_PRODUCT_MONTHLY
// (and the euro products CREEM_PRODUCT_WEEKLY_EUR, CREEM_PRODUCT_MONTHLY_EUR).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { HANDLED_EVENTS, subscriptionOf, subscriptionRow, userIdFrom, verifySignature } from '../_shared/creem.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const raw = await req.text();
  const signed = await verifySignature(raw, req.headers.get('creem-signature'), Deno.env.get('CREEM_WEBHOOK_SECRET') ?? '');
  if (!signed) return json(401, { error: 'bad_signature' });

  // deno-lint-ignore no-explicit-any
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return json(400, { error: 'bad_json' });
  }
  const id = event?.id;
  const type = event?.eventType;
  if (typeof id !== 'string' || typeof type !== 'string') return json(400, { error: 'bad_event' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: seen } = await admin.from('web_webhook_events').select('event_id').eq('event_id', id).maybeSingle();
  if (seen) {
    console.log(JSON.stringify({ event: id, type, note: 'duplicate' }));
    return json(200, { ok: true, duplicate: true });
  }

  let note: string | undefined;
  const sub = HANDLED_EVENTS.has(type) ? subscriptionOf(event) : null;
  if (sub && typeof sub.id === 'string') {
    const { data: existing } = await admin.from('web_subscriptions').select('*').eq('creem_subscription_id', sub.id).maybeSingle();
    const userId = existing?.user_id ?? userIdFrom(event);
    const { data: u } = userId ? await admin.auth.admin.getUserById(userId) : { data: { user: null } };
    if (!u?.user) {
      // Not bought through the web app (no user id): nothing to open.
      note = 'no_user';
    } else {
      const { data: grace } = await admin.from('web_config').select('value').eq('key', 'past_due_grace_days').maybeSingle();
      const row = subscriptionRow(event, existing, {
        productIds: {
          weekly: [Deno.env.get('CREEM_PRODUCT_WEEKLY'), Deno.env.get('CREEM_PRODUCT_WEEKLY_EUR')],
          monthly: [Deno.env.get('CREEM_PRODUCT_MONTHLY'), Deno.env.get('CREEM_PRODUCT_MONTHLY_EUR')],
        },
        graceDays: Number(grace?.value ?? 7),
      });
      if (row) {
        const { error } = await admin.from('web_subscriptions').upsert({ user_id: u.user.id, ...row }, { onConflict: 'creem_subscription_id' });
        if (error) return json(500, { error: 'db' }); // Creem retries
      } else {
        note = 'older_event';
      }
    }
  } else if (HANDLED_EVENTS.has(type)) {
    note = 'no_subscription';
  }
  await admin.from('web_webhook_events').insert({ event_id: id, type });
  // One line per event in the function log (no personal data): what was done.
  console.log(JSON.stringify({ event: id, type, created_at: event.created_at ?? null, subscription: sub?.id ?? null, note: note ?? 'applied' }));
  return json(200, { ok: true, ...(note ? { note } : {}) });
});
