-- Undoes 20261206150000_web_sprechen.sql.
begin;
drop function if exists public.web_take_tts_chars(uuid, int);
drop table if exists public.web_tts_cache;
delete from public.web_config where key in ('tts_chars_per_day', 'tts_chars_per_day_testers');
create or replace function public.web_my_usage()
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
commit;
