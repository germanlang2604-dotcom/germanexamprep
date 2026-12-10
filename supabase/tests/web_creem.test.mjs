// Creem as a second payment provider (migration 20261211090000): Creem and
// Paddle subscriptions side by side in web_subscriptions, access and plans
// the same for both, the provider chosen in web_config.
import { createDb, migrate } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const err = async (sql) => { try { await db.exec(sql); return null; } catch (e) { return e.code; } };
const C = '00000000-0000-0000-0000-0000000000d1', P = '00000000-0000-0000-0000-0000000000d2';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${C}', 'c@example.com', now()), ('${P}', 'p@example.com', now())`);

const [cfg] = await one(`select value #>> '{}' as v from public.web_config where key = 'payment_provider'`);
check('payment_provider is creem', cfg?.v === 'creem');

await db.exec(`insert into public.web_subscriptions (user_id, provider, creem_subscription_id, creem_customer_id, product, billing_interval, status, current_period_end)
  values ('${C}', 'creem', 'sub_c1', 'cust_c1', 'all', 'week', 'active', now() + interval '6 days')`);
check('old Paddle rows still fit (provider paddle by default)', await err(`insert into public.web_subscriptions (user_id, paddle_subscription_id, product, billing_interval, status, current_period_end)
  values ('${P}', 'sub_p1', 'all', 'month', 'active', now() + interval '20 days')`) === null);
const plans = await one(`select public.web_plan_for('${C}') c, public.web_plan_for('${P}') p`);
check('plans: Creem weekly, Paddle monthly', plans[0].c === 'weekly' && plans[0].p === 'monthly');
const acc = await one(`select public.web_has_access('${C}', 'goethe', 'c1') a`);
check('a Creem subscription opens the web exams', acc[0].a === true);
check('a Creem row needs its Creem id', await err(`insert into public.web_subscriptions (user_id, provider, product, status) values ('${C}', 'creem', 'all', 'active')`) === '23514');
check('a Creem row cannot carry a Paddle id', await err(`insert into public.web_subscriptions (user_id, provider, creem_subscription_id, paddle_subscription_id, product, status)
  values ('${C}', 'creem', 'sub_c2', 'sub_px', 'all', 'active')`) === '23514');
check('unknown provider refused', await err(`insert into public.web_subscriptions (user_id, provider, creem_subscription_id, product, status) values ('${C}', 'stripe', 'x', 'all', 'active')`) === '23514');
check('Creem subscription ids are unique', await err(`insert into public.web_subscriptions (user_id, provider, creem_subscription_id, product, status) values ('${C}', 'creem', 'sub_c1', 'all', 'active')`) === '23505');
await db.exec(`update public.web_subscriptions set status = 'canceled', current_period_end = now() - interval '1 minute' where creem_subscription_id = 'sub_c1'`);
const after = await one(`select public.web_plan_for('${C}') c, public.web_has_access('${C}', 'goethe', 'c1') a`);
check('canceled (refund): no plan, no access', after[0].c === null && after[0].a === false);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
