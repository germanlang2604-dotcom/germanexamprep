-- Phase 6 (Sprechen):
-- 1. web_tts_cache: voiced fixed texts (Prüferin lines, partner intro and
--    presentation, Teil 2 question) for exams whose audio files are missing.
--    Each text is voiced once and served from here afterwards. Service role
--    only: the partner's presentation is secret until it is played.
-- 2. TTS quota: characters voiced per user and day (web_usage.tts_chars),
--    limits in web_config. Only text that is really voiced counts (not
--    cache hits).
-- web_attempts.transcript (Sprechen state and turns) already exists and is
-- written only by Edge Functions; users can read their own row.
begin;

create table public.web_tts_cache (
  key        text primary key,          -- sha256(model | voice | text)
  voice      text not null,
  chars      int not null,
  mp3        bytea not null,
  created_at timestamptz not null default now()
);
comment on table public.web_tts_cache is 'Voiced fixed texts for the web Sprechen exam. Service role only.';
alter table public.web_tts_cache enable row level security;
revoke all on table public.web_tts_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.web_tts_cache to service_role;

insert into public.web_config (key, value) values
  ('tts_chars_per_day', '15000'::jsonb),
  ('tts_chars_per_day_testers', '60000'::jsonb)
on conflict (key) do nothing;

-- Takes p_chars characters of today's TTS quota; false (nothing taken) when
-- the limit would be passed.
create function public.web_take_tts_chars(p_user_id uuid, p_chars int)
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

revoke all on function public.web_take_tts_chars(uuid, int) from public, anon, authenticated;
grant execute on function public.web_take_tts_chars(uuid, int) to service_role;
revoke all on function public.web_my_usage() from public, anon;
grant execute on function public.web_my_usage() to authenticated;

commit;
