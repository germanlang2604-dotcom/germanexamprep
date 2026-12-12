-- Funnel measurement in our own database (no third party).
--
-- public.web_events: one row per step of the funnel. No e-mail, no IP, no
-- free text: the user's id (null when signed out; set to null when the
-- account is deleted), the exam (provider, level, exam, module) and a few
-- short, fixed properties. Rows of testers and of test accounts are marked
-- "internal" and left out of the summaries.
--
-- Events and where they come from:
--   app_open              the app (once per browser session; source = site |
--                         other | direct, page = the site page it came from)
--   signup                the app, after a successful sign-up
--   paywall_view          the app, when the plans sheet or the end of the
--                         free version is shown (path = the app page)
--   exam_start            trigger: a web_attempts row is created
--   module_done           trigger: an attempt leaves "in_progress" (free = the
--                         module is part of the free version)
--   checkout_start        web-checkout, when a checkout is opened
--   subscription_created  trigger: a web_subscriptions row is created (by the
--                         payment webhook)
--
-- The app writes only through web_track() (three events, fixed properties).
-- Analytics never blocks an exam or a payment: the triggers swallow errors.
--
-- Summaries for the SQL editor: web_funnel_daily, web_funnel_weekly and
-- web_funnel_exams (not reachable through the API).

begin;

create table public.web_events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  event       text not null check (event in ('app_open', 'signup', 'paywall_view', 'exam_start',
                                             'module_done', 'checkout_start', 'subscription_created')),
  user_id     uuid references auth.users (id) on delete set null,
  internal    boolean not null default false,
  provider    text check (provider in ('goethe', 'telc')),
  level       text check (level in ('a1', 'a2', 'b1', 'b2', 'c1', 'c2')),
  exam_number int,
  module      text,
  props       jsonb not null default '{}'::jsonb check (pg_column_size(props) < 600)
);
create index web_events_at_idx on public.web_events (at);
create index web_events_event_at_idx on public.web_events (event, at);
alter table public.web_events enable row level security;
revoke all on table public.web_events from anon, authenticated;

-- Testers and test accounts (example.com addresses of the live tests).
create or replace function public.web_events_internal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and exists (
       select 1 from auth.users u
        where u.id = new.user_id
          and (lower(u.email) like '%@example.com'
               or exists (select 1 from public.web_testers t where t.email = lower(u.email)))) then
    new.internal := true;
  end if;
  return new;
end;
$$;
revoke all on function public.web_events_internal() from public, anon, authenticated;
create trigger web_events_internal before insert on public.web_events
  for each row execute function public.web_events_internal();

-- Only short, known properties; everything else is dropped.
create or replace function public.web_event_props(p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(k, left(v #>> '{}', 120)), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) as e(k, v)
   where k in ('source', 'page', 'path', 'plan', 'provider', 'free', 'status')
     and jsonb_typeof(v) in ('string', 'boolean', 'number');
$$;
revoke all on function public.web_event_props(jsonb) from public, anon, authenticated;

-- The app's events. app_open and signup may come signed out.
create or replace function public.web_track(p_event text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_props jsonb := public.web_event_props(p_props);
  v_path  text := v_props ->> 'path';
  m       text[];
begin
  if p_event not in ('app_open', 'signup', 'paywall_view') then
    raise exception 'unknown event' using errcode = '22023';
  end if;
  if p_event = 'paywall_view' and auth.uid() is null then
    return;
  end if;
  -- /exam/telc/c1/1/hoeren, /telc/b2, /goethe/c1 ...
  m := regexp_match(coalesce(v_path, ''), '^/(?:app/)?(?:exam/)?(goethe|telc)/(b2|c1)(?:/([0-9]{1,2})/([a-z]+))?');
  insert into public.web_events (event, user_id, provider, level, exam_number, module, props)
  values (p_event, auth.uid(), m[1], m[2], m[3]::int, m[4], v_props);
end;
$$;
revoke all on function public.web_track(text, jsonb) from public;
grant execute on function public.web_track(text, jsonb) to anon, authenticated;

-- exam_start and module_done from web_attempts.
create or replace function public.web_events_attempt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mod record;
begin
  begin
    if tg_op = 'INSERT' then
      select provider, level, exam_number, module, is_free into v_mod
        from public.web_exam_modules where id = new.module_id;
      insert into public.web_events (event, user_id, provider, level, exam_number, module, props)
      values ('exam_start', new.user_id, v_mod.provider, v_mod.level, v_mod.exam_number, v_mod.module,
              jsonb_build_object('free', coalesce(v_mod.is_free, false)));
    elsif old.status = 'in_progress' and new.status in ('submitted', 'scored') then
      select provider, level, exam_number, module, is_free into v_mod
        from public.web_exam_modules where id = new.module_id;
      insert into public.web_events (event, user_id, provider, level, exam_number, module, props)
      values ('module_done', new.user_id, v_mod.provider, v_mod.level, v_mod.exam_number, v_mod.module,
              jsonb_build_object('free', coalesce(v_mod.is_free, false)));
    end if;
  exception when others then
    null; -- never block an exam
  end;
  return null;
end;
$$;
revoke all on function public.web_events_attempt() from public, anon, authenticated;
create trigger web_events_attempt_insert after insert on public.web_attempts
  for each row execute function public.web_events_attempt();
create trigger web_events_attempt_done after update of status on public.web_attempts
  for each row execute function public.web_events_attempt();

-- subscription_created from web_subscriptions (written by the payment webhooks).
create or replace function public.web_events_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.web_events (event, user_id, props)
    values ('subscription_created', new.user_id,
            public.web_event_props(jsonb_build_object('provider', new.provider, 'plan', new.billing_interval, 'status', new.status)));
  exception when others then
    null; -- never block a payment
  end;
  return null;
end;
$$;
revoke all on function public.web_events_subscription() from public, anon, authenticated;
create trigger web_events_subscription after insert on public.web_subscriptions
  for each row execute function public.web_events_subscription();

-- ---------------------------------------------------------------- summaries
-- Days and weeks in German time. "users" columns count distinct accounts.
create view public.web_funnel_daily as
select (e.at at time zone 'Europe/Berlin')::date                                            as day,
       count(*) filter (where event = 'app_open')                                           as app_opens,
       count(*) filter (where event = 'app_open' and props ->> 'source' = 'site')           as site_to_app,
       count(*) filter (where event = 'signup')                                             as signups,
       count(*) filter (where event = 'exam_start')                                         as exam_starts,
       count(distinct user_id) filter (where event = 'exam_start')                          as exam_start_users,
       count(*) filter (where event = 'module_done' and props ->> 'free' = 'true')          as free_modules_done,
       count(distinct user_id) filter (where event = 'module_done' and props ->> 'free' = 'true') as free_done_users,
       count(distinct user_id) filter (where event = 'paywall_view')                        as paywall_users,
       count(*) filter (where event = 'checkout_start')                                     as checkout_starts,
       count(distinct user_id) filter (where event = 'checkout_start')                      as checkout_users,
       count(*) filter (where event = 'subscription_created')                               as subscriptions
  from public.web_events e
 where not e.internal
 group by 1;

create view public.web_funnel_weekly as
select date_trunc('week', e.at at time zone 'Europe/Berlin')::date                          as week,
       count(*) filter (where event = 'app_open')                                           as app_opens,
       count(*) filter (where event = 'app_open' and props ->> 'source' = 'site')           as site_to_app,
       count(*) filter (where event = 'signup')                                             as signups,
       count(*) filter (where event = 'exam_start')                                         as exam_starts,
       count(distinct user_id) filter (where event = 'exam_start')                          as exam_start_users,
       count(*) filter (where event = 'module_done' and props ->> 'free' = 'true')          as free_modules_done,
       count(distinct user_id) filter (where event = 'module_done' and props ->> 'free' = 'true') as free_done_users,
       count(distinct user_id) filter (where event = 'paywall_view')                        as paywall_users,
       count(*) filter (where event = 'checkout_start')                                     as checkout_starts,
       count(distinct user_id) filter (where event = 'checkout_start')                      as checkout_users,
       count(*) filter (where event = 'subscription_created')                               as subscriptions
  from public.web_events e
 where not e.internal
 group by 1;

-- Per exam and module, the last 30 days.
create view public.web_funnel_exams as
select provider, level, module,
       count(*) filter (where event = 'exam_start')            as starts,
       count(distinct user_id) filter (where event = 'exam_start') as start_users,
       count(*) filter (where event = 'module_done')           as done,
       count(*) filter (where event = 'paywall_view')          as paywall_views
  from public.web_events
 where not internal and at > now() - interval '30 days' and provider is not null
 group by 1, 2, 3;

revoke all on public.web_funnel_daily, public.web_funnel_weekly, public.web_funnel_exams from anon, authenticated;

commit;
