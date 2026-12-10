-- Undoes 20261210140000_web_evaluation_plan_quota.sql: one Schreiben limit
-- for every account (evaluations_per_day, 30), testers 50; web_usage_limit
-- as in 20261207160000.
begin;

delete from public.web_config where key in ('evaluations_per_day_none', 'evaluations_per_day_weekly', 'evaluations_per_day_monthly');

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

commit;
