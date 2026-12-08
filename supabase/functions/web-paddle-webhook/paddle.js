// Paddle Billing webhooks: signature check and the mapping of subscription
// events to a web_subscriptions row. Pure functions (Deno and Node).
// Docs: https://developer.paddle.com/webhooks/signature-verification

/** Paddle-Signature: "ts=1671552777;h1=eb4d0dc8…" (h1 may repeat). */
export function parseSignature(header) {
  const out = { ts: null, h1: [] };
  for (const part of String(header ?? '').split(';')) {
    const [k, v] = part.split('=');
    if (k === 'ts' && /^\d+$/.test(v ?? '')) out.ts = Number(v);
    if (k === 'h1' && /^[0-9a-f]{64}$/.test(v ?? '')) out.h1.push(v);
  }
  return out;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** HMAC-SHA256 of `${ts}:${rawBody}` with the destination's secret. */
export async function signatureFor(secret, ts, rawBody) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}:${rawBody}`)));
}

function sameHex(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * True when the body was signed with [secret] within [toleranceSec] of
 * [nowSec] (replays of old deliveries are refused).
 */
export async function verifySignature(rawBody, header, secret, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300) {
  if (!secret) return false;
  const { ts, h1 } = parseSignature(header);
  if (ts === null || h1.length === 0) return false;
  if (Math.abs(nowSec - ts) > toleranceSec) return false;
  const want = await signatureFor(secret, ts, rawBody);
  return h1.some((h) => sameHex(h, want));
}

export const SUBSCRIPTION_EVENTS = new Set([
  'subscription.created', 'subscription.updated', 'subscription.activated', 'subscription.canceled',
  'subscription.past_due', 'subscription.paused', 'subscription.resumed', 'subscription.trialing',
]);
export const HANDLED_EVENTS = new Set([...SUBSCRIPTION_EVENTS, 'transaction.completed']);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const userIdFrom = (data) => (UUID.test(data?.custom_data?.user_id ?? '') ? data.custom_data.user_id.toLowerCase() : null);

/**
 * The plan's billing interval: from the configured price ids (weekly /
 * monthly), else from the price's billing cycle.
 */
export function intervalFor(item, prices = {}) {
  const id = item?.price?.id;
  if (id && id === prices.monthly) return 'month';
  if (id && id === prices.weekly) return 'week';
  const i = item?.price?.billing_cycle?.interval;
  return ['day', 'week', 'month', 'year'].includes(i) ? i : null;
}

/**
 * The web_subscriptions values for a subscription event, or null when an
 * older event arrives after a newer one ([existing].last_event_at).
 * One web subscription opens every web exam: product 'all'.
 */
export function subscriptionRow(event, existing, { prices = {}, graceDays = 7 } = {}) {
  const d = event.data ?? {};
  const at = event.occurred_at ?? new Date().toISOString();
  if (existing?.last_event_at && new Date(existing.last_event_at) > new Date(at)) return null;
  const item = (d.items ?? [])[0];
  const status = ['active', 'trialing', 'past_due', 'paused', 'canceled'].includes(d.status) ? d.status : 'canceled';
  const pastDue = status === 'past_due';
  const since = pastDue ? (existing?.past_due_since ?? at) : null;
  return {
    paddle_subscription_id: d.id,
    paddle_customer_id: d.customer_id ?? existing?.paddle_customer_id ?? null,
    product: 'all',
    price_id: item?.price?.id ?? existing?.price_id ?? null,
    billing_interval: intervalFor(item, prices) ?? existing?.billing_interval ?? null,
    status,
    current_period_end: d.current_billing_period?.ends_at ?? (status === 'canceled' ? (d.canceled_at ?? at) : existing?.current_period_end ?? null),
    scheduled_cancel_at: d.scheduled_change?.action === 'cancel' ? d.scheduled_change.effective_at : null,
    past_due_since: since,
    grace_until: since ? new Date(new Date(since).getTime() + graceDays * 86400_000).toISOString() : null,
    last_event_at: at,
  };
}
