// Tester preview (migration 20261214090000): unpublished modules are visible
// and usable for testers only; everyone else sees published modules only.
import { createDb, migrate } from './supabase_stub.mjs';

const db = await createDb();
await migrate(db);
let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
const as = (u) => db.exec(`select set_config('request.jwt.claims', '{"sub": "${u}", "role": "authenticated"}', false)`);
await db.exec(`update public.web_config set value = 'true'::jsonb where key = 'launched'`);
await db.exec(`insert into public.web_exam_modules (provider, level, exam_number, module, is_free, published, content) values
  ('goethe', 'b2', 1, 'lesen', true, true, '{}'::jsonb), ('telc', 'c1', 1, 'lesen', true, false, '{}'::jsonb)`);
const T = '00000000-0000-0000-0000-0000000000f1', U = '00000000-0000-0000-0000-0000000000f2';
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${T}', 'Tester@Example.org', now()), ('${U}', 'user@example.org', now())`);
await db.exec(`insert into public.web_testers (email) values ('tester@example.org')`);
const telc = (await db.query(`select id from public.web_exam_modules where provider = 'telc'`)).rows[0].id;
const seen = async () => (await db.query(`select provider from public.web_catalog() order by provider`)).rows.map((r) => r.provider).join(',');
const usable = async () => (await db.query(`select public.web_can_use_module('${telc}') as ok`)).rows[0].ok;

await as(U);
check('a user sees published modules only', (await seen()) === 'goethe');
check('a user cannot use an unpublished module', (await usable()) === false);
check('web_is_tester is false for a user', (await db.query('select public.web_is_tester() as t')).rows[0].t === false);
await as(T);
check('a tester also sees the unpublished module', (await seen()) === 'goethe,telc');
check('a tester can use the unpublished module', (await usable()) === true);
check('web_is_tester matches the address in any letter case', (await db.query('select public.web_is_tester() as t')).rows[0].t === true);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
