-- Phase 7 quota rules (as in the mobile app, exam_provider.dart):
-- - only the speaking exam is limited: starting it ("Bereit") takes one of
--   today's speaking sessions, whether or not it is finished; Weekly Pass
--   2 a day, Monthly Premium 3 (manual grants count as Monthly); testers
--   keep their own limit;
-- - the day starts at midnight UTC+1 (fixed, no daylight saving), like the
--   mobile app's DateTime.now().toUtc().add(Duration(hours: 1));
-- - Schreiben has no visible daily limit: only a hidden safety cap (30 a day)
--   besides the length cap per text; TTS keeps its hidden cost cap;
-- - web_start_speaking starts the exam and takes the session in one locked
--   step, so two tabs starting at the same moment take one session only, and
--   an exam already started (reload, lost connection) takes none.
begin;

insert into public.web_config (key, value) values
  ('speaking_sessions_per_day_weekly', '2'::jsonb),
  ('speaking_sessions_per_day_monthly', '3'::jsonb)
on conflict (key) do update set value = excluded.value;
update public.web_config set value = '30'::jsonb where key = 'evaluations_per_day';
update public.web_config set value = '50'::jsonb where key = 'evaluations_per_day_testers';

-- Today in the quota sense: the date at UTC+1.
create function public.web_quota_day()
returns date
language sql
stable
set search_path = ''
as $$
  select ((now() at time zone 'UTC') + interval '1 hour')::date;
$$;

-- When today's quota starts again (next midnight UTC+1).
create function public.web_quota_resets_at()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((public.web_quota_day() + 1)::timestamp at time zone 'UTC') - interval '1 hour';
$$;

-- The user's paid plan: 'monthly' (monthly or yearly subscription, or a
-- manual grant), 'weekly', or null. Same active rules as web_has_access.
create function public.web_plan_for(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.web_manual_grants g
       where (g.user_id = p_user_id
              or (g.user_id is null and g.email = (select lower(u.email) from auth.users u where u.id = p_user_id)))
         and (g.expires_at is null or g.expires_at > now())
    ) then 'monthly'
    when exists (
      select 1 from public.web_subscriptions s
       where s.user_id = p_user_id and s.billing_interval in ('month', 'year')
         and ((s.status in ('active', 'trialing') and s.current_period_end + interval '3 days' > now())
              or (s.status = 'past_due' and s.grace_until > now())
              or (s.status <> 'paused' and s.scheduled_cancel_at is not null and s.current_period_end > now()))
    ) then 'monthly'
    when exists (
      select 1 from public.web_subscriptions s
       where s.user_id = p_user_id
         and ((s.status in ('active', 'trialing') and s.current_period_end + interval '3 days' > now())
              or (s.status = 'past_due' and s.grace_until > now())
              or (s.status <> 'paused' and s.scheduled_cancel_at is not null and s.current_period_end > now()))
    ) then 'weekly'
    else null
  end;
$$;

-- Daily limit of one kind. Speaking sessions depend on the plan (no plan:
-- 0; the module is locked anyway); testers have their own limits.
create or replace function public.web_usage_limit(p_user_id uuid, p_kind text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select exists (
      select 1 from public.web_testers t join auth.users u on lower(u.email) = t.email where u.id = p_user_id
    ) as tester
  )
  select coalesce((
    select (c.value #>> '{}')::int from public.web_config c, t
     where c.key = case
       when t.tester then p_kind || '_per_day_testers'
       when p_kind = 'speaking_sessions' then 'speaking_sessions_per_day_' || coalesce(public.web_plan_for(p_user_id), 'none')
       else p_kind || '_per_day'
     end), 0);
$$;

create or replace function public.web_take_usage(p_user_id uuid, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int := public.web_usage_limit(p_user_id, p_kind);
  d date := public.web_quota_day();
  ok boolean;
begin
  if p_kind not in ('evaluations', 'speaking_sessions') then
    raise exception 'unknown usage kind %', p_kind using errcode = '22023';
  end if;
  insert into public.web_usage (user_id, day) values (p_user_id, d) on conflict do nothing;
  if p_kind = 'evaluations' then
    update public.web_usage set evaluations = evaluations + 1
     where user_id = p_user_id and day = d and evaluations < lim returning true into ok;
  else
    update public.web_usage set speaking_sessions = speaking_sessions + 1
     where user_id = p_user_id and day = d and speaking_sessions < lim returning true into ok;
  end if;
  return coalesce(ok, false);
end;
$$;

create or replace function public.web_give_back_usage(p_user_id uuid, p_kind text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.web_usage set
    evaluations = case when p_kind = 'evaluations' then greatest(evaluations - 1, 0) else evaluations end,
    speaking_sessions = case when p_kind = 'speaking_sessions' then greatest(speaking_sessions - 1, 0) else speaking_sessions end
   where user_id = p_user_id and day = public.web_quota_day();
$$;

create or replace function public.web_take_tts_chars(p_user_id uuid, p_chars int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int := public.web_usage_limit(p_user_id, 'tts_chars');
  d date := public.web_quota_day();
  ok boolean;
begin
  if p_chars is null or p_chars < 0 then
    raise exception 'bad character count' using errcode = '22023';
  end if;
  insert into public.web_usage (user_id, day) values (p_user_id, d) on conflict do nothing;
  update public.web_usage set tts_chars = tts_chars + p_chars
   where user_id = p_user_id and day = d and tts_chars + p_chars <= lim returning true into ok;
  return coalesce(ok, false);
end;
$$;

create or replace function public.web_my_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'evaluations', jsonb_build_object('used', coalesce(u.evaluations, 0), 'limit', public.web_usage_limit(auth.uid(), 'evaluations')),
    'speaking_sessions', jsonb_build_object('used', coalesce(u.speaking_sessions, 0), 'limit', public.web_usage_limit(auth.uid(), 'speaking_sessions')),
    'tts_chars', jsonb_build_object('used', coalesce(u.tts_chars, 0), 'limit', public.web_usage_limit(auth.uid(), 'tts_chars')),
    'plan', public.web_plan_for(auth.uid()),
    'resets_at', public.web_quota_resets_at())
    from (select 1) one
    left join public.web_usage u on u.user_id = auth.uid() and u.day = public.web_quota_day()
   where auth.uid() is not null;
$$;

-- Starts a Sprechen attempt and takes one speaking session, in one step on a
-- locked row: 'started', 'already' (started before: nothing taken), 'quota'
-- (no session left: nothing changed) or 'not_found'.
create function public.web_start_speaking(p_user_id uuid, p_attempt_id uuid, p_transcript jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  cur jsonb;
begin
  select a.transcript into cur from public.web_attempts a
   where a.id = p_attempt_id and a.user_id = p_user_id and a.status = 'in_progress'
     for update;
  if not found then
    return 'not_found';
  end if;
  if cur is not null and cur->>'started_at' is not null then
    return 'already';
  end if;
  if not public.web_take_usage(p_user_id, 'speaking_sessions') then
    return 'quota';
  end if;
  update public.web_attempts set transcript = p_transcript where id = p_attempt_id;
  return 'started';
end;
$$;

revoke all on function public.web_quota_day(), public.web_quota_resets_at() from public, anon;
grant execute on function public.web_quota_day(), public.web_quota_resets_at() to authenticated, service_role;
revoke all on function public.web_plan_for(uuid) from public, anon, authenticated;
revoke all on function public.web_start_speaking(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.web_plan_for(uuid), public.web_start_speaking(uuid, uuid, jsonb) to service_role;

commit;
