// A minimal stand-in for a Supabase database inside PGlite (Postgres in
// WASM): the API roles, auth.users, auth.uid() as Supabase defines it, and
// Supabase's default privileges (new tables and functions in public are
// granted to anon/authenticated/service_role).
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

export const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

export async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, email_confirmed_at timestamptz, aud text, role text,
      is_sso_user boolean not null default false, is_anonymous boolean not null default false);
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
      )::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  `);
  return db;
}

export async function migrate(db) {
  for (const f of fs.readdirSync(`${root}/migrations`).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(`${root}/migrations/${f}`, 'utf8'));
  }
}
