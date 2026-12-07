// Phase 5/6 migration: daily quotas (web_usage + web_config), tester limit,
// give back, clients can only read their own use.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const U = '00000000-0000-0000-0000-0000000000c1', T = '00000000-0000-0000-0000-0000000000c2';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${U}', 'u@example.com', now()), ('${T}', 't@example.com', now());
  insert into public.web_testers (email) values ('t@example.com');`);
const take = async (u, k = 'evaluations') => (await one(`select public.web_take_usage('${u}', '${k}') as ok`))[0].ok;

const got = [];
for (let i = 0; i < 31; i++) got.push(await take(U));
// Schreiben has no visible daily limit; the hidden safety cap is 30 (migration 20261207130000).
check('user: safety cap 30 evaluations a day, the 31st is refused', got.filter(Boolean).length === 30 && got[30] === false);
await one(`select public.web_give_back_usage('${U}', 'evaluations')`);
check('give back frees one', await take(U) === true && await take(U) === false);
let n = 0; for (let i = 0; i < 51; i++) if (await take(T)) n++;
check('tester: 50 a day', n === 50);
const s = []; for (let i = 0; i < 4; i++) s.push(await take(U, 'speaking_sessions'));
check('speaking sessions: 3 a day', JSON.stringify(s) === JSON.stringify([true, true, true, false]));
await db.exec(`update public.web_config set value = '32' where key = 'evaluations_per_day'`);
check('limit comes from web_config', await take(U) === true);
let bad = 'ok'; try { await take(U, 'x'); } catch (e) { bad = e.code; }
check('unknown kind refused', bad === '22023');

async function asUser(uid, sql) {
  await db.exec(`select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false); set role authenticated`);
  try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { err: e.code ?? e.message }; } finally { await db.exec('reset role'); }
}
const mine = await asUser(U, `select public.web_my_usage() as u`);
check('user reads own use and limits', mine.rows?.[0].u.evaluations.used === 31 && mine.rows[0].u.evaluations.limit === 32
  && mine.rows[0].u.speaking_sessions.limit === 3);
check('users cannot take quota themselves', (await asUser(U, `select public.web_take_usage('${U}', 'evaluations')`)).err === '42501');
check('users cannot give back', (await asUser(U, `select public.web_give_back_usage('${U}', 'evaluations')`)).err === '42501');
check('users cannot write web_usage', (await asUser(U, `update public.web_usage set evaluations = 0`)).err !== undefined);

await db.exec(fs.readFileSync(`${root}/rollback/20261206120000_web_usage_quota.down.sql`, 'utf8'));
const left = await one(`select count(*)::int as n from pg_proc where proname in ('web_take_usage','web_give_back_usage','web_my_usage','web_usage_limit')`);
check('rollback removes the functions', left[0].n === 0);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
