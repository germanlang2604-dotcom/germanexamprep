import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSignature, signatureFor, verifySignature, subscriptionRow, intervalFor, userIdFrom } from './paddle.js';

const secret = 'pdl_ntfset_test_secret';
const body = '{"event_id":"evt_1","event_type":"subscription.created"}';

test('signature: Paddle-Signature parsed; valid within 5 min; wrong secret, body, old ts refused', async () => {
  const ts = 1765190000;
  const h1 = await signatureFor(secret, ts, body);
  assert.deepEqual(parseSignature(`ts=${ts};h1=${h1}`), { ts, h1: [h1] });
  assert.equal(await verifySignature(body, `ts=${ts};h1=${h1}`, secret, ts + 10), true);
  assert.equal(await verifySignature(body, `ts=${ts};h1=${h1}`, 'other', ts + 10), false);
  assert.equal(await verifySignature(body + ' ', `ts=${ts};h1=${h1}`, secret, ts + 10), false);
  assert.equal(await verifySignature(body, `ts=${ts};h1=${h1}`, secret, ts + 301), false, 'replay after 5 min');
  assert.equal(await verifySignature(body, `h1=${h1}`, secret, ts), false);
  assert.equal(await verifySignature(body, '', secret, ts), false);
  assert.equal(await verifySignature(body, `ts=${ts};h1=${h1}`, '', ts), false, 'no secret configured');
  // During secret rotation Paddle sends two h1 values.
  assert.equal(await verifySignature(body, `ts=${ts};h1=${'0'.repeat(64)};h1=${h1}`, secret, ts), true);
});

const prices = { weekly: 'pri_week', monthly: 'pri_month' };
const sub = (over = {}) => ({
  event_id: 'evt_x', event_type: 'subscription.created', occurred_at: '2026-12-08T12:00:00.000Z',
  data: { id: 'sub_1', status: 'active', customer_id: 'ctm_1', custom_data: { user_id: 'AAAAAAAA-0000-4000-8000-000000000001' },
    items: [{ price: { id: 'pri_week', billing_cycle: { interval: 'week', frequency: 1 } } }],
    current_billing_period: { starts_at: '2026-12-08T12:00:00Z', ends_at: '2026-12-15T12:00:00Z' }, scheduled_change: null, ...over },
});

test('user id from custom_data (UUID only)', () => {
  assert.equal(userIdFrom(sub().data), 'aaaaaaaa-0000-4000-8000-000000000001');
  assert.equal(userIdFrom({ custom_data: { user_id: "x'; drop" } }), null);
  assert.equal(userIdFrom({}), null);
});

test('plan from the price id (weekly / monthly), else the billing cycle', () => {
  assert.equal(intervalFor({ price: { id: 'pri_month', billing_cycle: { interval: 'week' } } }, prices), 'month');
  assert.equal(intervalFor({ price: { id: 'pri_week' } }, prices), 'week');
  assert.equal(intervalFor({ price: { id: 'pri_other', billing_cycle: { interval: 'year' } } }, prices), 'year');
});

test('created: active weekly row for every web exam (product all)', () => {
  const r = subscriptionRow(sub(), null, { prices });
  assert.deepEqual({ ...r }, {
    paddle_subscription_id: 'sub_1', paddle_customer_id: 'ctm_1', product: 'all', price_id: 'pri_week', billing_interval: 'week',
    status: 'active', current_period_end: '2026-12-15T12:00:00Z', scheduled_cancel_at: null, past_due_since: null, grace_until: null,
    last_event_at: '2026-12-08T12:00:00.000Z' });
});

test('cancel at period end: scheduled_cancel_at set, access until the period ends', () => {
  const r = subscriptionRow(sub({ scheduled_change: { action: 'cancel', effective_at: '2026-12-15T12:00:00Z' } }), null, { prices });
  assert.equal(r.status, 'active');
  assert.equal(r.scheduled_cancel_at, '2026-12-15T12:00:00Z');
});

test('canceled: status canceled, period ends at canceled_at', () => {
  const e = sub({ status: 'canceled', current_billing_period: null, canceled_at: '2026-12-09T08:00:00Z' });
  const r = subscriptionRow(e, { last_event_at: '2026-12-08T12:00:00Z', current_period_end: '2026-12-15T12:00:00Z' }, { prices });
  assert.equal(r.status, 'canceled');
  assert.equal(r.current_period_end, '2026-12-09T08:00:00Z');
});

test('past_due: grace starts once (7 days) and is cleared when active again', () => {
  const e1 = { ...sub({ status: 'past_due' }), occurred_at: '2026-12-15T13:00:00Z' };
  const r1 = subscriptionRow(e1, { last_event_at: '2026-12-08T12:00:00Z' }, { prices, graceDays: 7 });
  assert.equal(r1.past_due_since, '2026-12-15T13:00:00Z');
  assert.equal(r1.grace_until, '2026-12-22T13:00:00.000Z');
  const e2 = { ...sub({ status: 'past_due' }), occurred_at: '2026-12-16T13:00:00Z' };
  assert.equal(subscriptionRow(e2, { ...r1 }, { prices }).past_due_since, '2026-12-15T13:00:00Z', 'not moved');
  const e3 = { ...sub({ status: 'active' }), occurred_at: '2026-12-17T13:00:00Z' };
  const r3 = subscriptionRow(e3, { ...r1 }, { prices });
  assert.equal(r3.past_due_since, null);
  assert.equal(r3.grace_until, null);
});

test('an older event after a newer one changes nothing', () => {
  assert.equal(subscriptionRow(sub(), { last_event_at: '2026-12-09T00:00:00Z' }, { prices }), null);
});
