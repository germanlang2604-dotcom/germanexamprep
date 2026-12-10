// Daily quotas (web_usage + web_config): migrations 20261206120000 and
// 20261207160000 (rules of the mobile app). Only the speaking exam has a
// visible limit, per plan (Weekly 2, Monthly 3, manual grant = Monthly, no
// plan 0, testers 10); Schreiben: no plan 2 a day (migration 20261210140000),
// plans a hidden safety cap (30), testers 50;
// the day starts at midnight UTC+1; web_start_speaking starts an exam and
// takes one session in one locked step. Clients only read their own use.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const U = '00000000-0000-0000-0000-0000000000c1', T = '00000000-0000-0000-0000-0000000000c2';
const M = '00000000-0000-0000-0000-0000000000c3', G = '00000000-0000-0000-0000-0000000000c4', N = '00000000-0000-0000-0000-0000000000c5';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values
    ('${U}', 'u@example.com', now()), ('${T}', 't@example.com', now()), ('${M}', 'm@example.com', now()),
    ('${G}', 'g@example.com', now()), ('${N}', 'n@example.com', now());
  insert into public.web_testers (email) values ('t@example.com');
  insert into public.web_subscriptions (user_id, paddle_subscription_id, product, billing_interval, status, current_period_end) values
    ('${U}', 'sub_week', 'all', 'week', 'active', now() + interval '5 days'),
    ('${M}', 'sub_month', 'all', 'month', 'active', now() + interval '20 days');
  insert into public.web_manual_grants (email, user_id, product) values ('g@example.com', '${G}', 'all');`);
const take = async (u, k = 'evaluations') => (await one(`select public.web_take_usage('${u}', '${k}') as ok`))[0].ok;
const takeN = async (u, k, n) => { let c = 0; for (let i = 0; i < n; i++) if (await take(u, k)) c++; return c; };

// Day and plan
const [d] = await one(`select public.web_quota_day() = ((now() at time zone 'UTC') + interval '1 hour')::date as same,
  public.web_quota_resets_at() = ((public.web_quota_day() + 1)::timestamp at time zone 'UTC') - interval '1 hour' as resets,
  public.web_quota_resets_at() > now() and public.web_quota_resets_at() <= now() + interval '24 hours' as within_day`);
check('the quota day is the date at UTC+1 (mobile: toUtc() + 1 h)', d.same === true);
check('it starts again at the next midnight UTC+1, within 24 h', d.resets === true && d.within_day === true);
const plans = await one(`select public.web_plan_for('${U}') u, public.web_plan_for('${M}') m, public.web_plan_for('${G}') g, public.web_plan_for('${N}') n`);
check('plans: weekly, monthly, manual grant = monthly, none', JSON.stringify(plans[0]) === JSON.stringify({ u: 'weekly', m: 'monthly', g: 'monthly', n: null }));

// Speaking: per plan
check('Weekly Pass: 2 speaking exams a day', await takeN(U, 'speaking_sessions', 4) === 2);
check('Monthly Premium: 3 a day', await takeN(M, 'speaking_sessions', 4) === 3);
check('manual grant: 3 a day', await takeN(G, 'speaking_sessions', 4) === 3);
check('no plan: none (Sprechen is locked for free accounts)', await takeN(N, 'speaking_sessions', 2) === 0);
check('tester: 10 a day', await takeN(T, 'speaking_sessions', 11) === 10);
await db.exec(`update public.web_subscriptions set billing_interval = 'month' where user_id = '${U}'`);
check('upgrade to monthly the same day: one more (used ones stay counted, as in the mobile app)', await takeN(U, 'speaking_sessions', 3) === 1);
await one(`select public.web_give_back_usage('${M}', 'speaking_sessions')`);
check('give back frees one', await takeN(M, 'speaking_sessions', 2) === 1);

// Schreiben: no plan 2 a day (free preview keeps its scoring); plans keep the hidden cap 30; testers 50
check('Schreiben without a plan: 2 a day', await takeN(N, 'evaluations', 3) === 2);
check('Schreiben Weekly Pass: hidden safety cap 30 a day', await takeN(U, 'evaluations', 31) === 30);
check('Schreiben Monthly Premium: 30 a day', await takeN(M, 'evaluations', 31) === 30);
check('Schreiben manual grant: 30 a day', await takeN(G, 'evaluations', 31) === 30);
check('tester: 50 a day', await takeN(T, 'evaluations', 51) === 50);
await db.exec(`update public.web_config set value = '3' where key = 'evaluations_per_day_none'`);
check('limit comes from web_config', await take(N) === true);
await db.exec(`delete from public.web_config where key = 'evaluations_per_day_weekly'`);
const [fb] = await one(`select public.web_usage_limit('${U}', 'evaluations') as l`);
check('a plan without its own key falls back to evaluations_per_day (30)', fb.l === 30);
let bad = 'ok'; try { await take(N, 'x'); } catch (e) { bad = e.code; }
check('unknown kind refused', bad === '22023');

// A new day: yesterday's use (UTC+1 date) does not count
await db.exec(`update public.web_usage set day = day - 1 where user_id = '${U}'`);
check('a new day (UTC+1) starts with the full quota', await takeN(U, 'speaking_sessions', 4) === 3);

// web_start_speaking: start + take in one locked step
const W = '00000000-0000-0000-0000-0000000000c6';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${W}', 'w@example.com', now());
  insert into public.web_subscriptions (user_id, paddle_subscription_id, product, billing_interval, status, current_period_end) values
    ('${W}', 'sub_w', 'all', 'week', 'active', now() + interval '5 days');
  insert into public.web_exam_modules (provider, level, exam_number, module, published, is_free, content) values
    ('goethe','b2',1,'sprechen',true,false,'{"type":"sprechen"}'), ('goethe','b2',2,'sprechen',true,false,'{"type":"sprechen"}'),
    ('goethe','b2',3,'sprechen',true,false,'{"type":"sprechen"}');
  insert into public.web_attempts (user_id, module_id) select '${W}', id from public.web_exam_modules where module = 'sprechen';`);
const att = await one(`select a.id, m.exam_number n from public.web_attempts a join public.web_exam_modules m on m.id = a.module_id where a.user_id = '${W}' order by 2`);
const tr = `'{"topic":"1","started_at":"2026-12-07T10:00:00Z","turns":{}}'::jsonb`;
const start = async (id) => (await one(`select public.web_start_speaking('${W}', '${id}', ${tr}) r`))[0].r;
const used = async () => (await one(`select coalesce(sum(speaking_sessions), 0)::int n from public.web_usage where user_id = '${W}' and day = public.web_quota_day()`))[0].n;
const both = await one(`select public.web_start_speaking('${W}', '${att[0].id}', ${tr}) a, public.web_start_speaking('${W}', '${att[0].id}', ${tr}) b`);
check('two tabs start the same exam at once: one started, the other "already"; one session taken',
  [both[0].a, both[0].b].sort().join(',') === 'already,started' && await used() === 1);
check('reload / lost connection: starting again takes nothing', await start(att[0].id) === 'already' && await used() === 1);
check('another exam: the second session', await start(att[1].id) === 'started' && await used() === 2);
const before = (await one(`select transcript from public.web_attempts where id = '${att[2].id}'`))[0].transcript;
check('no session left: "quota", the exam is not started', await start(att[2].id) === 'quota' && await used() === 2
  && JSON.stringify((await one(`select transcript from public.web_attempts where id = '${att[2].id}'`))[0].transcript) === JSON.stringify(before));
check('someone else\'s attempt: not found', (await one(`select public.web_start_speaking('${U}', '${att[2].id}', ${tr}) r`))[0].r === 'not_found');

async function asUser(uid, sql) {
  await db.exec(`select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false); set role authenticated`);
  try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { err: e.code ?? e.message }; } finally { await db.exec('reset role'); }
}
const mine = await asUser(W, `select public.web_my_usage() as u`);
const u = mine.rows?.[0].u;
check('user reads own use, limits, plan and when it starts again',
  u?.speaking_sessions.used === 2 && u.speaking_sessions.limit === 2 && u.plan === 'weekly' && u.evaluations.limit === 30 && typeof u.resets_at === 'string');
check('users cannot take quota themselves', (await asUser(W, `select public.web_take_usage('${W}', 'evaluations')`)).err === '42501');
check('users cannot start speaking through the database', (await asUser(W, `select public.web_start_speaking('${W}', '${att[2].id}', ${tr})`)).err === '42501');
check('users cannot give back', (await asUser(W, `select public.web_give_back_usage('${W}', 'evaluations')`)).err === '42501');
check('users cannot write web_usage', (await asUser(W, `update public.web_usage set evaluations = 0`)).err !== undefined);

// Rollbacks
await db.exec(fs.readFileSync(`${root}/rollback/20261207160000_web_speaking_plan_quota.down.sql`, 'utf8'));
let left = await one(`select count(*)::int as n from pg_proc where proname in ('web_start_speaking','web_plan_for','web_quota_day','web_quota_resets_at')`);
check('rollback of the plan rules removes their functions', left[0].n === 0);
const [cfg] = await one(`select (select value #>> '{}' from public.web_config where key = 'evaluations_per_day') e,
  (select count(*)::int from public.web_config where key like 'speaking_sessions_per_day_%ly') k`);
check('…and restores one speaking limit and 4 Schreiben evaluations', cfg.e === '4' && cfg.k === 0 && await takeN(N, 'speaking_sessions', 4) === 3);
await db.exec(fs.readFileSync(`${root}/rollback/20261206120000_web_usage_quota.down.sql`, 'utf8'));
left = await one(`select count(*)::int as n from pg_proc where proname in ('web_take_usage','web_give_back_usage','web_my_usage','web_usage_limit')`);
check('rollback removes the functions', left[0].n === 0);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
