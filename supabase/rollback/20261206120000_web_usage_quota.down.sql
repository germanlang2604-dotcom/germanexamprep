-- Undoes 20261206120000_web_usage_quota.sql.
begin;
drop function if exists public.web_my_usage();
drop function if exists public.web_give_back_usage(uuid, text);
drop function if exists public.web_take_usage(uuid, text);
drop function if exists public.web_usage_limit(uuid, text);
delete from public.web_config where key in ('evaluations_per_day', 'evaluations_per_day_testers',
  'speaking_sessions_per_day', 'speaking_sessions_per_day_testers');
commit;
