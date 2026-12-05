-- Phase 5/6: daily quotas for AI evaluations (Schreiben) and speaking
-- sessions (Sprechen), counted in web_usage and set in web_config.
-- Testers (web_testers) get a higher limit.
--
-- web_take_usage / web_give_back_usage: service role only (Edge Functions).
-- web_my_usage(): the signed-in user's use and limits today (read only).
begin;

insert into public.web_config (key, value) values
  ('evaluations_per_day', '4'::jsonb),
  ('evaluations_per_day_testers', '20'::jsonb),
  ('speaking_sessions_per_day', '3'::jsonb),
  ('speaking_sessions_per_day_testers', '10'::jsonb)
on conflict (key) do nothing;

create function public.web_usage_limit(p_user_id uuid, p_kind text)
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

-- Takes one unit of today's quota; false when the limit is reached.
create function public.web_take_usage(p_user_id uuid, p_kind text)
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

-- Gives a unit back (the evaluation could not be done).
create function public.web_give_back_usage(p_user_id uuid, p_kind text)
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

create function public.web_my_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'evaluations', jsonb_build_object('used', coalesce(u.evaluations, 0), 'limit', public.web_usage_limit(auth.uid(), 'evaluations')),
    'speaking_sessions', jsonb_build_object('used', coalesce(u.speaking_sessions, 0), 'limit', public.web_usage_limit(auth.uid(), 'speaking_sessions')))
    from (select 1) one
    left join public.web_usage u on u.user_id = auth.uid() and u.day = current_date
   where auth.uid() is not null;
$$;

revoke all on function public.web_usage_limit(uuid, text) from public, anon, authenticated;
revoke all on function public.web_take_usage(uuid, text) from public, anon, authenticated;
revoke all on function public.web_give_back_usage(uuid, text) from public, anon, authenticated;
revoke all on function public.web_my_usage() from public, anon;
grant execute on function public.web_my_usage() to authenticated;
grant execute on function public.web_usage_limit(uuid, text), public.web_take_usage(uuid, text),
  public.web_give_back_usage(uuid, text) to service_role;

commit;
