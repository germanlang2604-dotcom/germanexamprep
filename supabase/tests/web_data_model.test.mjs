// Phase 2–4 migrations: apply cleanly, catalog order and attempt columns,
// and the rollbacks remove exactly their own objects (phase 1 stays).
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

// Phase 3 catalog: latest attempt status and latest score per module.
await db.exec(`
  insert into public.web_attempts (user_id, module_id, status, score, submitted_at, started_at)
  select '00000000-0000-0000-0000-0000000000aa', id, 'scored', 83, now() - interval '1 day', now() - interval '1 day'
    from public.web_exam_modules where exam_number = 1 and module = 'lesen';
  insert into public.web_attempts (user_id, module_id, started_at)
  select '00000000-0000-0000-0000-0000000000aa', id, now()
    from public.web_exam_modules where exam_number = 1 and module = 'lesen';
  set role authenticated;`);
rows = await one(`select exam_number || ':' || module as k, module_id is not null as has_id, attempt_status, last_score::int as last_score
                    from public.web_catalog() where exam_number = 1 and module in ('lesen', 'hoeren')`);
const now = await one(`select public.web_now() is not null as ok`);
await db.exec('reset role');
check('catalog: latest attempt in progress, last score kept', JSON.stringify(rows) === JSON.stringify([
  { k: '1:lesen', has_id: true, attempt_status: 'in_progress', last_score: 83 },
  { k: '1:hoeren', has_id: true, attempt_status: null, last_score: null }]));
check('web_now() callable by users', now[0].ok === true);

await db.exec(`delete from public.web_attempts; delete from public.web_exam_modules`);
await db.exec(fs.readFileSync(`${root}/rollback/20261220090000_web_passes.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261215090000_web_events.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261214090000_web_tester_preview.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261211090000_web_creem.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261210140000_web_evaluation_plan_quota.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261208140000_web_paddle_events.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261208120000_web_abandon_attempts.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261207160000_web_speaking_plan_quota.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261206150000_web_sprechen.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261206120000_web_usage_quota.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261206090000_web_hoeren_progress.down.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/rollback/20261205150000_web_catalog_attempts.down.sql`, 'utf8'));
rows = await one(`select count(*)::int as n from pg_proc where proname = 'web_now'`);
check('phase 3 rollback removes web_now', rows[0].n === 0);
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
