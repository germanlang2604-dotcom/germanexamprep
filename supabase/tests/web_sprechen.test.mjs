// Phase 6 migration: TTS cache is service only; TTS character quota.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;
const U = '00000000-0000-0000-0000-0000000000d1', T = '00000000-0000-0000-0000-0000000000d2';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${U}', 'u@example.com', now()), ('${T}', 't@example.com', now());
  insert into public.web_testers (email) values ('t@example.com');`);
const take = async (u, n) => (await one(`select public.web_take_tts_chars('${u}', ${n}) as ok`))[0].ok;

check('15000 characters a day', await take(U, 10000) === true && await take(U, 5000) === true && await take(U, 1) === false);
check('a refused request takes nothing', (await one(`select tts_chars from public.web_usage where user_id = '${U}'`))[0].tts_chars === 15000);
check('testers: 60000', await take(T, 60000) === true && await take(T, 1) === false);
let bad = 'ok'; try { await take(U, -5); } catch (e) { bad = e.code; }
check('negative count refused', bad === '22023');

async function asUser(uid, sql) {
  await db.exec(`select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', false); set role authenticated`);
  try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { err: e.code ?? e.message }; } finally { await db.exec('reset role'); }
}
const mine = await asUser(U, `select public.web_my_usage() as u`);
check('user reads tts use and limit', mine.rows?.[0].u.tts_chars.used === 15000 && mine.rows[0].u.tts_chars.limit === 15000
  && mine.rows[0].u.evaluations.limit === 2); // no plan: 2 Schreiben evaluations a day
check('users cannot take tts quota', (await asUser(U, `select public.web_take_tts_chars('${U}', 1)`)).err === '42501');
await db.exec(`insert into public.web_tts_cache (key, voice, chars, mp3) values ('k', 'marin', 3, '\\x00')`);
check('users cannot read the tts cache', (await asUser(U, `select * from public.web_tts_cache`)).err === '42501');
check('anon cannot read the tts cache', await (async () => {
  await db.exec('set role anon');
  try { await db.query('select * from public.web_tts_cache'); return false; } catch (e) { return e.code === '42501'; } finally { await db.exec('reset role'); }
})());

await db.exec(fs.readFileSync(`${root}/rollback/20261206150000_web_sprechen.down.sql`, 'utf8'));
const left = await one(`select to_regclass('public.web_tts_cache') is null as gone,
  (select count(*)::int from pg_proc where proname = 'web_take_tts_chars') as fn`);
check('rollback removes table and function', left[0].gone === true && left[0].fn === 0);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
