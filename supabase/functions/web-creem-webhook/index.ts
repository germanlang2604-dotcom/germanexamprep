// Creem webhook (creem.io, Merchant of Record). Creem calls it for
// checkout.completed, subscription.* (active, paid, update, trialing,
// past_due, unpaid, paused, scheduled_cancel, canceled, expired),
// refund.created and dispute.created. The request must carry a valid
// creem-signature (HMAC-SHA256 of the raw body with CREEM_WEBHOOK_SECRET);
// every event is handled once (web_webhook_events), and an older event
// never overwrites a newer state (web_subscriptions.last_event_at).
// Since December 20, 2026 the web plans are one-time passes: a paid
// checkout of a pass product adds a row to web_passes (web_add_pass), and a
// full refund or a dispute of its order ends it. Subscriptions bought before
// keep being handled. Access and the daily limits follow from
// web_subscriptions and web_passes (web_has_access, web_plan_for); the app
// never grants access itself.
// Secrets: CREEM_WEBHOOK_SECRET, the pass products CREEM_PASS_WEEK,
// CREEM_PASS_MONTH, CREEM_PASS_WEEK_EUR, CREEM_PASS_MONTH_EUR, and the old
// subscription products CREEM_PRODUCT_WEEKLY, CREEM_PRODUCT_MONTHLY (+ _EUR).
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  HANDLED_EVENTS, passIds, passOf, revokedOrderOf, subscriptionOf, subscriptionRow, userIdFrom, verifySignature,
} from '../_shared/creem.js';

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
  const env = (k: string) => Deno.env.get(k);
  const pass = passOf(event, passIds(env));
  const revoked = revokedOrderOf(event);
  const sub = HANDLED_EVENTS.has(type) ? subscriptionOf(event) : null;
  if (pass) {
    const userId = userIdFrom(event);
    const { data: u } = userId ? await admin.auth.admin.getUserById(userId) : { data: { user: null } };
    if (!u?.user) {
      note = 'no_user';
    } else {
      const { error } = await admin.rpc('web_add_pass', {
        p_user_id: u.user.id, p_order_id: pass.orderId, p_customer_id: pass.customerId ?? null,
        p_product_id: pass.productId, p_plan: pass.plan, p_days: pass.days,
      });
      if (error) return json(500, { error: 'db' }); // Creem retries
      note = `pass_${pass.plan}`;
    }
  } else if (revoked && !sub) {
    const { data: rows, error } = await admin.from('web_passes').update({ revoked_at: new Date().toISOString() })
      .eq('creem_order_id', revoked).is('revoked_at', null).select('id');
    if (error) return json(500, { error: 'db' });
    note = rows?.length ? 'pass_revoked' : 'no_pass';
  } else if (sub && typeof sub.id === 'string') {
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
          weekly: [env('CREEM_PRODUCT_WEEKLY'), env('CREEM_PRODUCT_WEEKLY_EUR')],
          monthly: [env('CREEM_PRODUCT_MONTHLY'), env('CREEM_PRODUCT_MONTHLY_EUR')],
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
  console.log(JSON.stringify({ event: id, type, created_at: event.created_at ?? null, subscription: sub?.id ?? null, order: pass?.orderId ?? revoked ?? null, note: note ?? 'applied' }));
  return json(200, { ok: true, ...(note ? { note } : {}) });
});
