// One-time web passes (migration 20261220090000): a pass opens every web
// exam until ends_at, a second pass adds time, a 30-day pass is the monthly
// plan, revoked passes end at once, the same order is recorded once.
import { createDb, migrate } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const A = '00000000-0000-0000-0000-0000000000e1', B = '00000000-0000-0000-0000-0000000000e2';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${A}', 'a@example.com', now()), ('${B}', 'b@example.com', now())`);

let r = await one(`select public.web_plan_for('${A}') p, public.web_has_access('${A}', 'goethe', 'b2') a`);
check('no pass: no plan, no access', r[0].p === null && r[0].a === false);

const [p1] = await one(`select * from public.web_add_pass('${A}', 'ord_1', 'cust_a', 'prod_w', 'weekly', 7)`);
check('7-day pass runs 7 days from now', Math.abs(new Date(p1.ends_at) - new Date(p1.starts_at) - 7 * 864e5) < 1000 && Math.abs(new Date(p1.starts_at) - Date.now()) < 60e3);
r = await one(`select public.web_plan_for('${A}') p, public.web_has_access('${A}', 'telc', 'c1') a`);
check('7-day pass: weekly plan, access', r[0].p === 'weekly' && r[0].a === true);

const [again] = await one(`select * from public.web_add_pass('${A}', 'ord_1', 'cust_a', 'prod_w', 'weekly', 7)`);
const [cnt] = await one(`select count(*)::int n from public.web_passes where user_id = '${A}'`);
check('same order recorded once', again.id === p1.id && cnt.n === 1);

const [p2] = await one(`select * from public.web_add_pass('${A}', 'ord_2', 'cust_a', 'prod_m', 'monthly', 30)`);
check('second pass starts when the first ends', new Date(p2.starts_at).getTime() === new Date(p1.ends_at).getTime());
r = await one(`select public.web_plan_for('${A}') p`);
check('while the 7-day pass runs the plan stays weekly', r[0].p === 'weekly');

const [m] = await one(`select * from public.web_add_pass('${B}', 'ord_3', null, 'prod_m', 'monthly', 30)`);
r = await one(`select public.web_plan_for('${B}') p`);
check('30-day pass: monthly plan', r[0].p === 'monthly' && m.days === 30);

await db.exec(`update public.web_passes set revoked_at = now() where creem_order_id = 'ord_3'`);
r = await one(`select public.web_plan_for('${B}') p, public.web_has_access('${B}', 'goethe', 'b2') a`);
check('revoked pass: no plan, no access', r[0].p === null && r[0].a === false);

await db.exec(`update public.web_passes set starts_at = now() - interval '8 days', ends_at = now() - interval '1 day' where creem_order_id = 'ord_1'`);
await db.exec(`update public.web_passes set starts_at = now() + interval '1 hour', ends_at = now() + interval '30 days' where creem_order_id = 'ord_2'`);
r = await one(`select public.web_plan_for('${A}') p, public.web_has_access('${A}', 'goethe', 'b2') a`);
check('ended pass and not yet started pass: no access', r[0].p === null && r[0].a === false);

const ev = await one(`select count(*)::int n from public.web_events where event = 'subscription_created' and props ->> 'status' = 'pass'`);
check('each pass counts in the funnel', ev[0].n === 3);
let denied = null;
try { await db.exec(`set role authenticated; select public.web_add_pass('${A}', 'x', null, null, 'weekly', 7);`); } catch (e) { denied = e.code; }
await db.exec('reset role');
check('clients cannot add passes', denied === '42501');
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
