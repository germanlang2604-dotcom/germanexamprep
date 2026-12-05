// Runs the web app migrations against PGlite (Postgres in WASM) with a minimal
// stand-in for Supabase (roles, auth.users, auth.uid()). No Supabase needed.
//   cd supabase/tests && npm ci && npm test
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const q = (s, p) => db.query(s, p);
// Minimal stand-in for Supabase: roles, auth.users, auth.uid() from a setting.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- Supabase grants new public tables to the API roles by default:
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  insert into auth.users values
    ('00000000-0000-0000-0000-000000000001','Tester@Example.com', now()),
    ('00000000-0000-0000-0000-000000000002','reader@example.com', now()),
    ('00000000-0000-0000-0000-000000000003','tester2@example.com', null);
`);
await db.exec(fs.readFileSync(`${root}/migrations/20261205090000_web_launch_gate.sql`, 'utf8'));
await db.exec(fs.readFileSync(`${root}/migrations/20261205090000_web_launch_gate.sql`, 'utf8')); // idempotent
await db.exec(`insert into public.web_testers(email) values ('tester@example.com'), ('tester2@example.com')`);

let fails = 0;
const check = (name, ok) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) fails++; };
async function as(role, uid, sql) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${role};`);
  try { return { rows: (await q(sql)).rows }; } catch (e) { return { error: e.message }; } finally { await db.exec('reset role'); }
}
const access = async (uid) => (await as('authenticated', uid, 'select public.web_my_access() a')).rows?.[0]?.a;

let a = await access('00000000-0000-0000-0000-000000000001');
check('tester (mixed-case email) allowed before launch', a.allowed === true && a.tester === true && a.launched === false);
a = await access('00000000-0000-0000-0000-000000000002');
check('non-tester sees coming soon before launch', a.allowed === false && a.tester === false);
a = await access('00000000-0000-0000-0000-000000000003');
check('unverified tester is not allowed', a.allowed === false && a.email_confirmed === false);
let r = await as('authenticated', '', 'select public.web_my_access()');
check('no session -> error', !!r.error);
r = await as('anon', '', 'select public.web_my_access()');
check('anon cannot call web_my_access', /permission denied/.test(r.error || ''));
r = await as('authenticated', '00000000-0000-0000-0000-000000000002', "select public.web_access_for('00000000-0000-0000-0000-000000000001')");
check('clients cannot call web_access_for', /permission denied/.test(r.error || ''));
r = await as('service_role', '', "select public.web_access_for('00000000-0000-0000-0000-000000000002') a");
check('service role can call web_access_for', r.rows?.[0]?.a?.allowed === false);
for (const t of ['web_config', 'web_testers']) {
  for (const role of ['anon', 'authenticated']) {
    r = await as(role, '00000000-0000-0000-0000-000000000002', `select * from public.${t}`);
    check(`${role} cannot read ${t}`, /permission denied/.test(r.error || ''));
  }
}
r = await as('authenticated', '00000000-0000-0000-0000-000000000002', "insert into public.web_testers(email) values ('reader@example.com')");
check('authenticated cannot add itself as tester', /permission denied/.test(r.error || ''));
r = await as('authenticated', '00000000-0000-0000-0000-000000000002', "update public.web_config set value='true'");
check('authenticated cannot flip launched', /permission denied/.test(r.error || ''));
r = await as('postgres', '', "insert into public.web_testers(email) values ('Upper@Example.com')");
check('tester emails must be lower-case', !!r.error);

await db.exec(`update public.web_config set value = 'true'::jsonb where key = 'launched'`);
a = await access('00000000-0000-0000-0000-000000000002');
check('after launch everyone verified is allowed', a.allowed === true && a.launched === true);
a = await access('00000000-0000-0000-0000-000000000003');
check('after launch unverified still not allowed', a.allowed === false);

await db.exec(fs.readFileSync(`${root}/rollback/20261205090000_web_launch_gate.down.sql`, 'utf8'));
r = await q("select count(*)::int n from pg_class where relname like 'web\\_%'");
const fn = await q("select count(*)::int n from pg_proc where proname like 'web\\_%'");
check('rollback removes every web_ object', r.rows[0].n === 0 && fn.rows[0].n === 0);
r = await q('select count(*)::int n from auth.users');
check('rollback leaves other data alone', r.rows[0].n === 3);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
