// Phase 2 migration: applies cleanly after phase 1, catalog order, and the
// rollback removes exactly the phase 2 objects (phase 1 stays).
import fs from 'fs';
import { createDb, migrate, root } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const one = async (sql) => (await db.query(sql)).rows;

const phase2 = ['web_exam_modules', 'web_solutions', 'web_subscriptions', 'web_manual_grants',
  'web_attempts', 'web_usage', 'web_webhook_events'];
let rows = await one(`select relname from pg_class where relname = any($1) and relrowsecurity`.replace('$1', `array[${phase2.map((t) => `'${t}'`).join(',')}]`));
check('all 7 tables exist with RLS on', rows.length === 7);
rows = await one(`select value from public.web_config where key = 'past_due_grace_days'`);
check('past_due_grace_days = 7', rows[0]?.value === 7);

// Catalog order: lesen, hoeren, schreiben, sprechen within an exam.
await db.exec(`
  insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000aa', 'a@example.com', now());
  insert into public.web_testers (email) values ('a@example.com');
  insert into public.web_exam_modules (provider, level, exam_number, module, published, is_free) values
    ('goethe','b2',2,'sprechen',true,false), ('goethe','b2',1,'hoeren',true,true),
    ('goethe','b2',1,'sprechen',true,false), ('goethe','b2',1,'lesen',true,true), ('goethe','b2',1,'schreiben',true,false);
  select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated"}', false);
  set role authenticated;`);
rows = await one(`select exam_number || ':' || module as k, locked from public.web_catalog()`);
await db.exec('reset role');
check('catalog order and locks', JSON.stringify(rows.map((r) => r.k + (r.locked ? '*' : ''))) ===
  JSON.stringify(['1:lesen', '1:hoeren', '1:schreiben*', '1:sprechen*', '2:sprechen*']));

const before = await one(`select updated_at from public.web_exam_modules where exam_number = 1 and module = 'lesen'`);
await db.exec(`update public.web_exam_modules set content = '{"v":2}' where exam_number = 1 and module = 'lesen'`);
const after = await one(`select updated_at from public.web_exam_modules where exam_number = 1 and module = 'lesen'`);
check('updated_at follows edits', new Date(after[0].updated_at) >= new Date(before[0].updated_at));

await db.exec(`delete from public.web_exam_modules`);
await db.exec(fs.readFileSync(`${root}/rollback/20261205130000_web_data_model.down.sql`, 'utf8'));
rows = await one(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                  where n.nspname = 'public' and c.relkind = 'r' and relname like 'web\\_%' order by 1`);
check('rollback keeps only phase 1 tables', JSON.stringify(rows.map((r) => r.relname)) === JSON.stringify(['web_config', 'web_testers']));
rows = await one(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and proname like 'web\\_%' order by 1`);
check('rollback keeps only phase 1 functions', JSON.stringify(rows.map((r) => r.proname)) === JSON.stringify(['web_access_for', 'web_my_access']));
rows = await one(`select key from public.web_config order by 1`);
check('rollback keeps launched flag only', JSON.stringify(rows.map((r) => r.key)) === JSON.stringify(['launched']));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
