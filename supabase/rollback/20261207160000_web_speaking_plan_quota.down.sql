-- Undoes 20261207160000_web_speaking_plan_quota.sql: one speaking limit for
-- every plan (speaking_sessions_per_day), the day in UTC, Schreiben 4 a day
-- (testers 20); the functions as in 20261206120000 and 20261206150000.
begin;

drop function if exists public.web_start_speaking(uuid, uuid, jsonb);
create or replace function public.web_usage_limit(p_user_id uuid, p_kind text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select (c.value #>> '{}')::int from public.web_config c
     where c.key = p_kind || '_per_day' || case when exists (
       select 1 from public.web_testers t join auth.users u on lower(u.email) = t.email where u.id = p_user_id
     ) then '_testers' else '' end), 0);
$$;

create or replace function public.web_take_usage(p_user_id uuid, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int := public.web_usage_limit(p_user_id, p_kind);
  ok boolean;
begin
  if p_kind not in ('evaluations', 'speaking_sessions') then
    raise exception 'unknown usage kind %', p_kind using errcode = '22023';
  end if;
  insert into public.web_usage (user_id, day) values (p_user_id, current_date) on conflict do nothing;
  if p_kind = 'evaluations' then
    update public.web_usage set evaluations = evaluations + 1
     where user_id = p_user_id and day = current_date and evaluations < lim returning true into ok;
  else
    update public.web_usage set speaking_sessions = speaking_sessions + 1
     where user_id = p_user_id and day = current_date and speaking_sessions < lim returning true into ok;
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
   where user_id = p_user_id and day = current_date;
$$;

create or replace function public.web_take_tts_chars(p_user_id uuid, p_chars int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim int := public.web_usage_limit(p_user_id, 'tts_chars');
  ok boolean;
begin
  if p_chars is null or p_chars < 0 then
    raise exception 'bad character count' using errcode = '22023';
  end if;
  insert into public.web_usage (user_id, day) values (p_user_id, current_date) on conflict do nothing;
  update public.web_usage set tts_chars = tts_chars + p_chars
   where user_id = p_user_id and day = current_date and tts_chars + p_chars <= lim returning true into ok;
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
    'tts_chars', jsonb_build_object('used', coalesce(u.tts_chars, 0), 'limit', public.web_usage_limit(auth.uid(), 'tts_chars')))
    from (select 1) one
    left join public.web_usage u on u.user_id = auth.uid() and u.day = current_date
   where auth.uid() is not null;
$$;

drop function if exists public.web_plan_for(uuid);
drop function if exists public.web_quota_resets_at();
drop function if exists public.web_quota_day();
delete from public.web_config where key in ('speaking_sessions_per_day_weekly', 'speaking_sessions_per_day_monthly');
update public.web_config set value = '4'::jsonb where key = 'evaluations_per_day';
update public.web_config set value = '20'::jsonb where key = 'evaluations_per_day_testers';

commit;
