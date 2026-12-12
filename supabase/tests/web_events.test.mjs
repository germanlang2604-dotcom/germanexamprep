// Funnel events (migration 20261215090000): triggers on attempts and
// subscriptions, web_track for the app's events, internal accounts left out
// of the summaries, no access through the API.
import { createDb, migrate } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const rows = async (sql) => (await db.query(sql)).rows;
const as = async (u) => {
  await db.exec('reset role');
  await db.exec(u
    ? `select set_config('request.jwt.claims', '{"sub": "${u}", "role": "authenticated"}', false); set role authenticated;`
    : `select set_config('request.jwt.claims', '{"role": "anon"}', false); set role anon;`);
};
const sqlState = async (sql) => { try { await db.exec(sql); return 'ok'; } catch (e) { return e.code ?? e.message; } };

const U = '00000000-0000-0000-0000-0000000000e1', T = '00000000-0000-0000-0000-0000000000e2', X = '00000000-0000-0000-0000-0000000000e3';
await db.exec(`
  update public.web_config set value = 'true'::jsonb where key = 'launched';
  insert into auth.users (id, email, email_confirmed_at) values
    ('${U}', 'user@mail.test', now()), ('${T}', 'Tester@Mail.Test', now()), ('${X}', 'web-live-abc@example.com', now());
  insert into public.web_testers (email) values ('tester@mail.test');
  insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content) values
    ('telc', 'c1', 1, 'lesen', true, true, '{}'::jsonb), ('telc', 'c1', 2, 'sprechen', false, true, '{}'::jsonb);`);
const [free, paid] = (await rows(`select id from public.web_exam_modules order by exam_number`)).map((r) => r.id);

// exam_start / module_done from the attempts table.
await db.exec(`insert into public.web_attempts (user_id, module_id) values ('${U}', '${free}'), ('${U}', '${paid}'), ('${T}', '${free}')`);
let ev = await rows(`select event, provider, level, exam_number, module, props ->> 'free' as free, internal from public.web_events order by id`);
check('three exam_start events with the exam', ev.length === 3 && ev.every((e) => e.event === 'exam_start' && e.provider === 'telc' && e.level === 'c1'));
check('free flag and module from the module', ev[0].free === 'true' && ev[1].free === 'false' && ev[1].module === 'sprechen' && ev[1].exam_number === 2);
check('the tester row is internal (address in any case)', ev[2].internal === true && ev[0].internal === false);
await db.exec(`update public.web_attempts set status = 'scored', submitted_at = now() where user_id = '${U}' and module_id = '${free}'`);
await db.exec(`update public.web_attempts set score = 1 where user_id = '${U}' and module_id = '${free}'`);
ev = await rows(`select event from public.web_events where event = 'module_done'`);
check('module_done once when the attempt leaves in_progress', ev.length === 1);
await db.exec(`delete from public.web_attempts where user_id = '${U}' and module_id = '${paid}'`);
check('an abandoned attempt keeps its exam_start', (await rows(`select count(*)::int n from public.web_events where event = 'exam_start'`))[0].n === 3);

// subscription_created from the webhook's row.
await db.exec(`insert into public.web_subscriptions (user_id, provider, creem_subscription_id, creem_customer_id, product, billing_interval, status, current_period_end)
  values ('${U}', 'creem', 'sub_1', 'cus_1', 'all', 'month', 'active', now() + interval '30 days')`);
ev = await rows(`select props from public.web_events where event = 'subscription_created'`);
check('subscription_created with provider and plan, nothing else', ev.length === 1 && ev[0].props.provider === 'creem' && ev[0].props.plan === 'month' && !('creem_customer_id' in ev[0].props));

// The app's events through web_track.
await as(null);
check('signed out: app_open is stored', await sqlState(`select public.web_track('app_open', '{"source": "site", "page": "/telc-c1-exam-guide/", "email": "a@b.c"}'::jsonb)`) === 'ok');
check('signed out: signup is stored', await sqlState(`select public.web_track('signup')`) === 'ok');
check('signed out: paywall_view is ignored', await sqlState(`select public.web_track('paywall_view', '{"path": "/telc/c1"}'::jsonb)`) === 'ok');
check('unknown events are refused', await sqlState(`select public.web_track('exam_start')`) === '22023');
check('anon cannot read the events', await sqlState(`select * from public.web_events`) === '42501');
check('anon cannot read the summary', await sqlState(`select * from public.web_funnel_daily`) === '42501');
await as(U);
await db.exec(`select public.web_track('paywall_view', '{"path": "/exam/telc/c1/2/sprechen"}'::jsonb)`);
check('a user cannot read the events', await sqlState(`select * from public.web_events`) === '42501');
check('a user cannot insert events directly', await sqlState(`insert into public.web_events (event) values ('signup')`) === '42501');
await as(X);
await db.exec(`select public.web_track('paywall_view', '{"path": "/telc/b2"}'::jsonb)`);
await db.exec('reset role');

ev = await rows(`select event, user_id, provider, level, exam_number, module, props, internal from public.web_events where event in ('app_open', 'signup', 'paywall_view') order by id`);
check('app_open keeps source and page, drops the e-mail', ev[0].props.source === 'site' && ev[0].props.page === '/telc-c1-exam-guide/' && !('email' in ev[0].props) && ev[0].user_id === null);
check('paywall_view: user and exam from the path', ev[2].event === 'paywall_view' && ev[2].user_id === U && ev[2].level === 'c1' && ev[2].exam_number === 2 && ev[2].module === 'sprechen');
check('a test account (example.com) is internal', ev[3].internal === true && ev[3].level === 'b2');

// Summaries leave internal rows out.
const d = (await rows(`select * from public.web_funnel_daily`))[0];
check('daily summary counts the public funnel', d.app_opens === 1n || Number(d.app_opens) === 1);
check('daily: site_to_app, signups, starts (2 public), free done, paywall users, subscriptions',
  Number(d.site_to_app) === 1 && Number(d.signups) === 1 && Number(d.exam_starts) === 2 && Number(d.exam_start_users) === 1
  && Number(d.free_modules_done) === 1 && Number(d.paywall_users) === 1 && Number(d.subscriptions) === 1);
check('weekly summary has one row', (await rows(`select * from public.web_funnel_weekly`)).length === 1);
const ex = await rows(`select module, starts from public.web_funnel_exams order by module`);
check('per-module summary', JSON.stringify(ex.map((r) => `${r.module}:${r.starts}`)) === JSON.stringify(['lesen:1', 'sprechen:1']));

// Deleting an account keeps the counts without the link.
await db.exec(`delete from public.web_subscriptions where user_id = '${U}'; delete from public.web_attempts where user_id = '${U}'; delete from auth.users where id = '${U}'`);
check('deleted account: events stay, user_id is null', (await rows(`select count(*)::int n from public.web_events where user_id is null and event = 'exam_start'`))[0].n === 2);

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
