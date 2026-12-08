// Abandoning unfinished attempts (migration 20261208120000): the caller's
// in-progress attempts are deleted, handed-in ones and other users' attempts
// stay; anonymous callers delete nothing; the rollback removes the function.
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const me = '00000000-0000-0000-0000-0000000000d1';
const other = '00000000-0000-0000-0000-0000000000d2';
await db.exec(`
  insert into auth.users (id, email, email_confirmed_at) values ('${me}', 'a@example.com', now()), ('${other}', 'b@example.com', now());
  insert into public.web_testers (email) values ('a@example.com'), ('b@example.com');
  insert into public.web_exam_modules (provider, level, exam_number, module, published, is_free, content) values
    ('goethe','b2',1,'lesen',true,true,'{}'), ('goethe','b2',1,'hoeren',true,true,'{}'), ('goethe','b2',1,'schreiben',true,true,'{}');
  insert into public.web_attempts (user_id, module_id, status)
    select '${me}', id, case module when 'lesen' then 'scored' else 'in_progress' end from public.web_exam_modules;
  insert into public.web_attempts (user_id, module_id) select '${other}', id from public.web_exam_modules where module = 'lesen';
  update public.web_attempts set submitted_at = now(), score = 70 where status = 'scored';`);
const count = async (where) => Number((await db.query(`select count(*)::int n from public.web_attempts where ${where}`)).rows[0].n);
async function call(sub) {
  await db.exec(`select set_config('request.jwt.claims', '${sub ? JSON.stringify({ sub, role: 'authenticated' }) : ''}', false)`);
  await db.exec(sub ? 'set role authenticated' : 'set role anon');
  try { return (await db.query('select public.web_abandon_attempts() as n')).rows[0].n; } catch (e) { return e.code ?? e.message; } finally { await db.exec('reset role'); }
}
check('anonymous: not allowed', (await call(null)) === '42501');
check('caller: 2 unfinished attempts deleted', (await call(me)) === 2);
check('caller: handed-in attempt kept', (await count(`user_id = '${me}' and status = 'scored'`)) === 1);
check('caller: no unfinished attempt left', (await count(`user_id = '${me}' and status = 'in_progress'`)) === 0);
check('other user: unfinished attempt kept', (await count(`user_id = '${other}'`)) === 1);
check('again: nothing to delete', (await call(me)) === 0);
await db.exec(fs.readFileSync(`${root}/rollback/20261208120000_web_abandon_attempts.down.sql`, 'utf8'));
const left = (await db.query(`select count(*)::int n from pg_proc where proname = 'web_abandon_attempts'`)).rows[0].n;
check('rollback removes the function', Number(left) === 0);
console.log(fails ? `${fails} failed` : 'all passed');
if (fails) process.exit(1);
