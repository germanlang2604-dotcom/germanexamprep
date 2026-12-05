-- Web exam app (germanexamprep.org/app/), phase 1: launch gate.
--
-- The web app serves several exams (Goethe B2 first, C1 later) from the same
-- tables and functions, so nothing here is tied to one level. This gate is
-- the entrance to the whole app; which exams a user may take is decided by the
-- exam catalogue and web access (phases 2 and 7).
--
-- Before launch only addresses in web_testers get into the panel; everyone else
-- sees "Coming soon". On launch day:
--   update public.web_config set value = 'true'::jsonb, updated_at = now() where key = 'launched';
--
-- Everything here is new and prefixed web_. No existing table, function, policy
-- or Auth setting is touched. The tables have RLS on and no policies, and the
-- anon/authenticated roles have no grants on them, so the Data API cannot read
-- or change them; only the functions below (and the service role) can.

begin;

create table if not exists public.web_config (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
comment on table public.web_config is 'Web exam app settings (launched flag). Not readable through the Data API.';

alter table public.web_config enable row level security;
revoke all on table public.web_config from anon, authenticated;

insert into public.web_config (key, value)
values ('launched', 'false'::jsonb)
on conflict (key) do nothing;

create table if not exists public.web_testers (
  email    text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  note     text,
  added_at timestamptz not null default now()
);
comment on table public.web_testers is 'Web exam app: addresses allowed in before launch. Lower-case emails.';

alter table public.web_testers enable row level security;
revoke all on table public.web_testers from anon, authenticated;

-- Access of any user, for server code (Edge Functions with the service role,
-- later phases). Not callable by clients.
create or replace function public.web_access_for(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email     text;
  v_confirmed boolean;
  v_launched  boolean;
  v_tester    boolean;
begin
  select lower(u.email), u.email_confirmed_at is not null
    into v_email, v_confirmed
    from auth.users u
   where u.id = p_user_id;

  if not found then
    return jsonb_build_object('launched', false, 'tester', false,
                              'email_confirmed', false, 'allowed', false);
  end if;

  select coalesce((select c.value = 'true'::jsonb from public.web_config c where c.key = 'launched'), false)
    into v_launched;
  select exists (select 1 from public.web_testers t where t.email = v_email)
    into v_tester;

  return jsonb_build_object(
    'launched',        v_launched,
    'tester',          v_tester,
    'email_confirmed', v_confirmed,
    'allowed',         v_confirmed and (v_launched or v_tester)
  );
end;
$$;

revoke all on function public.web_access_for(uuid) from public, anon, authenticated;
grant execute on function public.web_access_for(uuid) to service_role;

-- Access of the signed-in user; called by the app as rpc('web_my_access').
create or replace function public.web_my_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  return public.web_access_for(auth.uid());
end;
$$;

revoke all on function public.web_my_access() from public, anon;
grant execute on function public.web_my_access() to authenticated;

commit;
