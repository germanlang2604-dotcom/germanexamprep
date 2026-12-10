-- Schreiben evaluations per plan (Canberk, December 2026): accounts without
-- a plan get 2 evaluations a day (the free preview keeps its automatic
-- scoring, with a daily limit); Weekly Pass and Monthly Premium keep the
-- hidden safety cap of 30 a day (manual grants count as Monthly); testers
-- keep 50. The day is the quota day (midnight UTC+1), as before.
-- Like speaking_sessions, the limit key is evaluations_per_day_<plan>;
-- evaluations_per_day stays as the fallback for a plan without its own key.
begin;

insert into public.web_config (key, value) values
  ('evaluations_per_day_none', '2'::jsonb),
  ('evaluations_per_day_weekly', '30'::jsonb),
  ('evaluations_per_day_monthly', '30'::jsonb)
on conflict (key) do update set value = excluded.value;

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
    ) as tester,
    coalesce(public.web_plan_for(p_user_id), 'none') as plan
  )
  select coalesce(
    (select (c.value #>> '{}')::int from public.web_config c, t
      where c.key = case
        when t.tester then p_kind || '_per_day_testers'
        when p_kind in ('speaking_sessions', 'evaluations') then p_kind || '_per_day_' || t.plan
        else p_kind || '_per_day'
      end),
    -- A plan without a key of its own: the kind's general limit.
    (select (c.value #>> '{}')::int from public.web_config c, t
      where not t.tester and p_kind = 'evaluations' and c.key = 'evaluations_per_day'),
    0);
$$;

commit;
