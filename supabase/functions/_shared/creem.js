// Creem (creem.io, Merchant of Record): webhook signature, the mapping of
// events to a web_subscriptions row or a one-time pass (web_passes), and
// the checkout request. Pure
// functions (Deno and Node), shared by web-creem-webhook and web-checkout.
// Docs: https://docs.creem.io/code/webhooks , /api-reference/endpoint/create-checkout

export const API_BASE = { test: 'https://test-api.creem.io', live: 'https://api.creem.io' };

/** API base URL for CREEM_ENV ('live' or anything else: test). */
export const apiBase = (env) => (String(env ?? '').toLowerCase() === 'live' ? API_BASE.live : API_BASE.test);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** creem-signature: hex HMAC-SHA256 of the raw request body with the webhook secret. */
export async function signatureFor(secret, rawBody) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
}

function sameHex(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** True when [header] is the body's signature with [secret]. */
export async function verifySignature(rawBody, header, secret) {
  if (!secret) return false;
  const sig = String(header ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sig)) return false;
  return sameHex(sig, await signatureFor(secret, rawBody));
}

// Events that change a subscription (the object is the subscription), the
// checkout (its object carries the subscription) and money taken back.
export const SUBSCRIPTION_EVENTS = new Set([
  'subscription.active', 'subscription.paid', 'subscription.update', 'subscription.trialing',
  'subscription.past_due', 'subscription.unpaid', 'subscription.paused', 'subscription.scheduled_cancel',
  'subscription.canceled', 'subscription.expired',
]);
export const REVOKE_EVENTS = new Set(['refund.created', 'dispute.created']);
export const HANDLED_EVENTS = new Set([...SUBSCRIPTION_EVENTS, ...REVOKE_EVENTS, 'checkout.completed']);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = (v) => (typeof v === 'string' ? v : v && typeof v.id === 'string' ? v.id : null);

/** The subscription object an event is about, or null. */
export function subscriptionOf(event) {
  const o = event?.object ?? {};
  if (SUBSCRIPTION_EVENTS.has(event?.eventType)) return o;
  if (event?.eventType === 'checkout.completed' || REVOKE_EVENTS.has(event?.eventType)) {
    return o.subscription && typeof o.subscription === 'object' ? o.subscription : null;
  }
  return null;
}

/**
 * The web user the event belongs to: metadata.user_id that web-checkout
 * put on the checkout (Creem copies it to the subscription).
 */
export function userIdFrom(event) {
  const o = event?.object ?? {};
  const sub = subscriptionOf(event);
  for (const m of [sub?.metadata, o.metadata, o.checkout?.metadata]) {
    const id = m?.user_id;
    if (typeof id === 'string' && UUID.test(id)) return id.toLowerCase();
  }
  return null;
}

/** Creem subscription status -> web_subscriptions.status. */
export function statusFor(s) {
  switch (s) {
    case 'active':
    case 'scheduled_cancel': // still active until the end of the period
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'paused':
      return 'paused';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    default:
      return 'canceled';
  }
}

/**
 * 'week' or 'month' from the configured product ids (one id or a list: the
 * US dollar and the euro product of a plan), else from the product.
 */
export function intervalFor(product, ids = {}) {
  const id = idOf(product);
  const has = (v) => (Array.isArray(v) ? v : [v]).some((x) => x && x === id);
  if (id && has(ids.monthly)) return 'month';
  if (id && has(ids.weekly)) return 'week';
  const i = product?.recurring_interval;
  if (['day', 'week', 'month', 'year'].includes(i)) return i;
  const p = String(product?.billing_period ?? '');
  const m = /^every-(day|week|month|year)$/.exec(p);
  return m ? m[1] : null;
}

const iso = (v) => {
  if (v == null || v === '') return null;
  let d;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) {
    const n = Number(v);
    d = new Date(n < 1e12 ? n * 1000 : n); // seconds or milliseconds
  } else {
    d = new Date(String(v));
  }
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/**
 * When the event happened, for ordering: its created_at (seconds or ms),
 * or [now] when it is missing or not plausible (before 2024), so that a
 * stray value never makes a new event look old.
 */
export function eventTime(event, now = new Date()) {
  const t = iso(event?.created_at);
  const ms = t ? Date.parse(t) : NaN;
  if (!Number.isFinite(ms) || ms < Date.UTC(2024, 0, 1)) return now.toISOString();
  return t;
}

/**
 * The web_subscriptions values for an event, or null when the event has no
 * subscription or an older event arrives after a newer one
 * ([existing].last_event_at). One web subscription opens every web exam:
 * product 'all'. A full refund or a dispute ends access at once.
 */
export function subscriptionRow(event, existing, { productIds = {}, graceDays = 7, now = new Date() } = {}) {
  const sub = subscriptionOf(event);
  if (!sub || typeof sub.id !== 'string') return null;
  const at = eventTime(event, now);
  if (existing?.last_event_at && new Date(existing.last_event_at) > new Date(at)) return null;
  const o = event.object ?? {};
  const product = typeof sub.product === 'object' && sub.product ? sub.product : (o.product ?? sub.product);
  let status = statusFor(sub.status);
  let periodEnd = iso(sub.current_period_end_date) ?? existing?.current_period_end ?? null;
  let scheduled = sub.status === 'scheduled_cancel' ? periodEnd : null;
  if (REVOKE_EVENTS.has(event.eventType)) {
    const t = o.transaction ?? {};
    const full = event.eventType === 'dispute.created'
      || o.status === 'succeeded' && (Number(o.refund_amount ?? t.refunded_amount ?? 0) >= Number(t.amount_paid ?? Infinity) || t.status === 'refunded');
    if (full) {
      status = 'canceled';
      periodEnd = at;
      scheduled = null;
    }
  }
  if (status === 'canceled' && !REVOKE_EVENTS.has(event.eventType)) {
    // Canceled at once (or at the end of the period, which is then over).
    periodEnd = iso(sub.canceled_at) ?? at;
    scheduled = null;
  }
  const pastDue = status === 'past_due';
  const since = pastDue ? (existing?.past_due_since ?? at) : null;
  return {
    provider: 'creem',
    creem_subscription_id: sub.id,
    creem_customer_id: idOf(sub.customer) ?? idOf(o.customer) ?? existing?.creem_customer_id ?? null,
    product: 'all',
    price_id: idOf(product) ?? existing?.price_id ?? null,
    billing_interval: intervalFor(product, productIds) ?? existing?.billing_interval ?? null,
    status,
    current_period_end: periodEnd,
    scheduled_cancel_at: scheduled,
    past_due_since: since,
    grace_until: since ? new Date(new Date(since).getTime() + graceDays * 86400_000).toISOString() : null,
    last_event_at: at,
  };
}

const RETURN_ORIGINS = ['https://germanexamprep.org'];

/** Where Creem sends the buyer back: the app's pricing page on an allowed origin. */
export function successUrl(origin) {
  const o = RETURN_ORIGINS.includes(origin) ? origin : RETURN_ORIGINS[0];
  return `${o}/app/pricing?checkout=done`;
}

/** Days of access a pass gives, by plan. */
export const PASS_DAYS = { weekly: 7, monthly: 30 };

/**
 * The Creem product of the pass for a plan ('weekly': 7 days, 'monthly':
 * 30 days): the euro product when [currency] is 'eur' and one is
 * configured, else the US dollar product. [env] reads a secret
 * (CREEM_PASS_WEEK, CREEM_PASS_MONTH, and the same with _EUR).
 */
export function productFor(plan, currency, env) {
  const base = plan === 'monthly' ? 'CREEM_PASS_MONTH' : 'CREEM_PASS_WEEK';
  const eur = currency === 'eur' ? env(`${base}_EUR`) : null;
  return eur || env(base) || null;
}

/** The pass product ids from the secrets: { weekly: [...], monthly: [...] }. */
export function passIds(env) {
  return {
    weekly: [env('CREEM_PASS_WEEK'), env('CREEM_PASS_WEEK_EUR')].filter(Boolean),
    monthly: [env('CREEM_PASS_MONTH'), env('CREEM_PASS_MONTH_EUR')].filter(Boolean),
  };
}

/**
 * The pass a checkout.completed event pays for, or null: a paid one-time
 * order of a configured pass product.
 * { orderId, customerId, productId, plan, days }
 */
export function passOf(event, ids = {}) {
  if (event?.eventType !== 'checkout.completed') return null;
  const o = event.object ?? {};
  if (o.subscription) return null;
  const order = typeof o.order === 'object' && o.order ? o.order : null;
  const orderId = idOf(o.order);
  if (!orderId) return null;
  if (order?.status && order.status !== 'paid') return null;
  const productId = idOf(o.product) ?? idOf(order?.product);
  const plan = (ids.monthly ?? []).includes(productId) ? 'monthly' : (ids.weekly ?? []).includes(productId) ? 'weekly' : null;
  if (!plan) return null;
  return { orderId, customerId: idOf(o.customer) ?? idOf(order?.customer), productId, plan, days: PASS_DAYS[plan] };
}

/**
 * The order whose pass a refund or dispute ends, or null. A refund ends
 * the pass only when it is full (the whole amount paid); a dispute always.
 */
export function revokedOrderOf(event) {
  if (!REVOKE_EVENTS.has(event?.eventType)) return null;
  const o = event.object ?? {};
  const t = typeof o.transaction === 'object' && o.transaction ? o.transaction : {};
  const full = event.eventType === 'dispute.created'
    || o.status === 'succeeded' && (Number(o.refund_amount ?? t.refunded_amount ?? 0) >= Number(t.amount_paid ?? Infinity) || t.status === 'refunded');
  if (!full) return null;
  return idOf(o.order) ?? idOf(t.order) ?? idOf(o.checkout?.order) ?? null;
}

/** Body of POST /v1/checkouts for a plan of the signed-in user. */
export function checkoutBody({ productId, userId, email, plan, origin, requestId }) {
  return {
    product_id: productId,
    request_id: requestId,
    units: 1,
    ...(email ? { customer: { email } } : {}),
    success_url: successUrl(origin),
    metadata: { user_id: userId, plan },
  };
}
