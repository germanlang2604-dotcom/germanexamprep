// node --test supabase/functions/web-creem-webhook/creem.test.mjs
// Creem webhook signature and event -> web_subscriptions mapping, on payloads
// shaped like https://docs.creem.io/code/webhooks (made-up ids).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  verifySignature, signatureFor, statusFor, intervalFor, subscriptionRow, userIdFrom, subscriptionOf, productFor, passOf, revokedOrderOf, passIds,
  checkoutBody, successUrl, apiBase, HANDLED_EVENTS, eventTime,
} from '../_shared/creem.js';

const SECRET = 'whsec_test_123';
const USER = '0b4c2f0e-1a2b-4c3d-8e9f-001122334455';
const product = (interval = 'month', id = 'prod_month') => ({ id, object: 'product', price: 4000, currency: 'USD', billing_type: 'recurring', billing_period: `every-${interval}`, recurring_interval: interval });
const sub = (o = {}) => ({
  id: 'sub_1', object: 'subscription', product: product(), customer: { id: 'cust_1', email: 'a@example.com' },
  status: 'active', current_period_start_date: '2026-12-10T10:00:00.000Z', current_period_end_date: '2027-01-10T10:00:00.000Z',
  canceled_at: null, metadata: { user_id: USER, plan: 'monthly' }, ...o,
});
const ev = (type, object, at = Date.parse('2026-12-10T10:00:05Z')) => ({ id: `evt_${type}_${at}`, eventType: type, created_at: at, object });

test('signature: hex HMAC-SHA256 of the raw body with the webhook secret', async () => {
  const body = JSON.stringify(ev('subscription.paid', sub()));
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('hex');
  assert.equal(await signatureFor(SECRET, body), good);
  assert.equal(await verifySignature(body, good, SECRET), true);
  assert.equal(await verifySignature(body, good.toUpperCase(), SECRET), true);
  assert.equal(await verifySignature(body + ' ', good, SECRET), false); // body changed
  assert.equal(await verifySignature(body, good, 'other'), false);
  assert.equal(await verifySignature(body, '', SECRET), false);
  assert.equal(await verifySignature(body, good, ''), false); // no secret configured: refuse
});

test('statuses: scheduled_cancel stays active until the period ends; unpaid counts as past_due', () => {
  assert.deepEqual(['active', 'scheduled_cancel', 'trialing', 'paused', 'past_due', 'unpaid', 'canceled', 'weird'].map(statusFor),
    ['active', 'active', 'trialing', 'paused', 'past_due', 'past_due', 'canceled', 'canceled']);
});

test('interval: configured product ids first, then the product', () => {
  assert.equal(intervalFor({ id: 'p_w' }, { weekly: 'p_w', monthly: 'p_m' }), 'week');
  assert.equal(intervalFor('p_m', { weekly: 'p_w', monthly: 'p_m' }), 'month');
  assert.equal(intervalFor(product('week', 'x')), 'week');
  assert.equal(intervalFor({ billing_period: 'every-month' }), 'month');
  assert.equal(intervalFor({}), null);
  // A plan with a US dollar and a euro product.
  const ids = { weekly: ['p_w', 'p_w_eur'], monthly: ['p_m', undefined] };
  assert.equal(intervalFor('p_w_eur', ids), 'week');
  assert.equal(intervalFor({ id: 'p_m' }, ids), 'month');
  assert.equal(intervalFor('other', ids), null);
});

test('checkout.completed: the user from the metadata, a Creem row with plan and period', () => {
  const checkout = { id: 'ch_1', object: 'checkout', product: product(), customer: { id: 'cust_1' }, status: 'completed',
    subscription: { ...sub(), product: 'prod_month', customer: 'cust_1' }, metadata: { user_id: USER, plan: 'monthly' } };
  const e = ev('checkout.completed', checkout);
  assert.equal(userIdFrom(e), USER);
  const row = subscriptionRow(e, null, { productIds: { monthly: 'prod_month' } });
  assert.deepEqual(row, {
    provider: 'creem', creem_subscription_id: 'sub_1', creem_customer_id: 'cust_1', product: 'all', price_id: 'prod_month',
    billing_interval: 'month', status: 'active', current_period_end: '2027-01-10T10:00:00.000Z', scheduled_cancel_at: null,
    past_due_since: null, grace_until: null, last_event_at: '2026-12-10T10:00:05.000Z',
  });
});

test('subscription.paid (weekly) and scheduled_cancel keep access until the period end', () => {
  const w = subscriptionRow(ev('subscription.paid', sub({ product: product('week', 'prod_week') })), null, { productIds: { weekly: 'prod_week' } });
  assert.equal(w.billing_interval, 'week');
  const s = subscriptionRow(ev('subscription.scheduled_cancel', sub({ status: 'scheduled_cancel' })), null);
  assert.equal(s.status, 'active');
  assert.equal(s.scheduled_cancel_at, '2027-01-10T10:00:00.000Z');
});

test('canceled ends access (period end = cancel time); past_due gets the grace period', () => {
  const c = subscriptionRow(ev('subscription.canceled', sub({ status: 'canceled', canceled_at: '2026-12-11T09:00:00.000Z' })), null);
  assert.equal(c.status, 'canceled');
  assert.equal(c.current_period_end, '2026-12-11T09:00:00.000Z');
  assert.equal(c.scheduled_cancel_at, null);
  const p = subscriptionRow(ev('subscription.past_due', sub({ status: 'past_due' })), null, { graceDays: 7 });
  assert.equal(p.status, 'past_due');
  assert.equal(p.past_due_since, '2026-12-10T10:00:05.000Z');
  assert.equal(p.grace_until, '2026-12-17T10:00:05.000Z');
  const again = subscriptionRow(ev('subscription.unpaid', sub({ status: 'unpaid' }), Date.parse('2026-12-12T10:00:00Z')), p);
  assert.equal(again.past_due_since, p.past_due_since); // the grace starts at the first past_due
  const back = subscriptionRow(ev('subscription.paid', sub(), Date.parse('2026-12-13T10:00:00Z')), again);
  assert.equal(back.past_due_since, null);
});

test('a full refund or a dispute ends access at once; a partial refund keeps it', () => {
  const at = Date.parse('2026-12-15T12:00:00Z');
  const refund = (amount) => ev('refund.created', { id: 'ref_1', object: 'refund', status: 'succeeded', refund_amount: amount,
    transaction: { id: 'tran_1', amount_paid: 4760, refunded_amount: amount, status: amount >= 4760 ? 'refunded' : 'partially_refunded' },
    subscription: sub({ status: 'canceled', canceled_at: '2026-12-15T11:59:00.000Z' }), checkout: { metadata: { user_id: USER } } }, at);
  const full = subscriptionRow(refund(4760), null);
  assert.equal(full.status, 'canceled');
  assert.equal(full.current_period_end, '2026-12-15T12:00:00.000Z');
  const partial = subscriptionRow(ev('refund.created', { ...refund(1000).object, subscription: sub() }, at), null);
  assert.equal(partial.status, 'active');
  const dispute = subscriptionRow(ev('dispute.created', { id: 'dsp_1', subscription: sub() }, at), null);
  assert.equal(dispute.status, 'canceled');
  assert.equal(userIdFrom(refund(4760)), USER);
});

test('an older event does not overwrite a newer state; unknown events have no subscription', () => {
  const newer = subscriptionRow(ev('subscription.canceled', sub({ status: 'canceled' }), Date.parse('2026-12-20T10:00:00Z')), null);
  assert.equal(subscriptionRow(ev('subscription.paid', sub(), Date.parse('2026-12-19T10:00:00Z')), newer), null);
  assert.equal(subscriptionOf(ev('credits.granted', {})), null);
  assert.equal(HANDLED_EVENTS.has('checkout.completed') && HANDLED_EVENTS.has('subscription.expired'), true);
  assert.equal(userIdFrom(ev('subscription.paid', sub({ metadata: { user_id: 'not-a-uuid' } }))), null);
});

test('checkout request: product, the user in the metadata, email prefilled, back to the app on an allowed origin', () => {
  const b = checkoutBody({ productId: 'prod_week', userId: USER, email: 'a@example.com', plan: 'weekly', origin: 'https://germanexamprep.org', requestId: 'r1' });
  assert.deepEqual(b, { product_id: 'prod_week', request_id: 'r1', units: 1, customer: { email: 'a@example.com' },
    success_url: 'https://germanexamprep.org/app/pricing?checkout=done', metadata: { user_id: USER, plan: 'weekly' } });
  assert.equal(successUrl('http://localhost:8080'), 'https://germanexamprep.org/app/pricing?checkout=done');
  assert.equal(successUrl('https://evil.example'), 'https://germanexamprep.org/app/pricing?checkout=done');
  assert.equal(apiBase('live'), 'https://api.creem.io');
  assert.equal(apiBase('test'), 'https://test-api.creem.io');
  assert.equal(apiBase(undefined), 'https://test-api.creem.io');
});

test('event time: milliseconds or seconds; a missing or implausible time counts as now (never as an old event)', () => {
  const now = new Date('2026-12-10T14:23:00Z');
  const ms = Date.parse('2026-12-10T14:22:16Z');
  assert.equal(eventTime({ created_at: ms }, now), '2026-12-10T14:22:16.000Z');
  assert.equal(eventTime({ created_at: ms / 1000 }, now), '2026-12-10T14:22:16.000Z'); // seconds
  assert.equal(eventTime({ created_at: String(ms) }, now), '2026-12-10T14:22:16.000Z');
  assert.equal(eventTime({ created_at: '2026-12-10T14:20:00Z' }, now), '2026-12-10T14:20:00.000Z');
  assert.equal(eventTime({}, now), now.toISOString());
  assert.equal(eventTime({ created_at: 12345 }, now), now.toISOString()); // 1970
  // A cancel whose time came in seconds is newer than the payment before it, so it is applied.
  const paid = subscriptionRow(ev('subscription.paid', sub(), Date.parse('2026-12-10T14:19:01Z')), null);
  const cancel = { ...ev('subscription.canceled', sub({ status: 'canceled', canceled_at: '2026-12-10T14:22:16.076Z' })), created_at: ms / 1000 };
  const row = subscriptionRow(cancel, paid, { now });
  assert.equal(row?.status, 'canceled');
  assert.equal(row?.current_period_end, '2026-12-10T14:22:16.076Z');
});

test('productFor: euro pass when asked and configured, else US dollars', () => {
  const env = (k) => ({ CREEM_PASS_WEEK: 'w', CREEM_PASS_MONTH: 'm', CREEM_PASS_WEEK_EUR: 'w_eur' })[k];
  assert.equal(productFor('weekly', 'eur', env), 'w_eur');
  assert.equal(productFor('weekly', 'usd', env), 'w');
  assert.equal(productFor('monthly', 'eur', env), 'm'); // no euro product: dollars
  assert.equal(productFor('monthly', 'usd', () => undefined), null);
  assert.deepEqual(passIds(env), { weekly: ['w', 'w_eur'], monthly: ['m'] });
});

test('passOf: a paid one-time order of a pass product', () => {
  const ids = { weekly: ['p_w', 'p_w_eur'], monthly: ['p_m'] };
  const ev = (o) => ({ id: 'evt', eventType: 'checkout.completed', object: { id: 'ch_1', ...o } });
  assert.deepEqual(passOf(ev({ order: { id: 'ord_1', status: 'paid', product: 'p_w_eur', customer: 'cus_1' }, product: { id: 'p_w_eur' }, customer: { id: 'cus_1' } }), ids),
    { orderId: 'ord_1', customerId: 'cus_1', productId: 'p_w_eur', plan: 'weekly', days: 7 });
  assert.equal(passOf(ev({ order: { id: 'ord_2', status: 'paid' }, product: { id: 'p_m' } }), ids).days, 30);
  assert.equal(passOf(ev({ order: { id: 'ord_3', status: 'pending' }, product: { id: 'p_m' } }), ids), null);
  assert.equal(passOf(ev({ order: { id: 'ord_4', status: 'paid' }, product: { id: 'other' } }), ids), null);
  assert.equal(passOf(ev({ order: { id: 'ord_5' }, product: { id: 'p_m' }, subscription: { id: 'sub_1' } }), ids), null);
  assert.equal(passOf({ eventType: 'subscription.paid', object: {} }, ids), null);
});

test('revokedOrderOf: full refunds and disputes end the pass', () => {
  assert.equal(revokedOrderOf({ eventType: 'refund.created', object: { status: 'succeeded', refund_amount: 1000, order: 'ord_1', transaction: { amount_paid: 1000 } } }), 'ord_1');
  assert.equal(revokedOrderOf({ eventType: 'refund.created', object: { status: 'succeeded', refund_amount: 500, order: 'ord_1', transaction: { amount_paid: 1000 } } }), null);
  assert.equal(revokedOrderOf({ eventType: 'dispute.created', object: { order: { id: 'ord_2' } } }), 'ord_2');
  assert.equal(revokedOrderOf({ eventType: 'checkout.completed', object: {} }), null);
});
