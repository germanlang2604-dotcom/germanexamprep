-- Testers get 10 Sprechen sessions a day (Canberk, launch, December 2026),
-- so that whole exams can be checked several times a day. Plans are
-- unchanged (Weekly Pass 2, Monthly Premium 3). The TTS budget for testers
-- (60 000 characters a day) covers 10 sessions.
begin;

insert into public.web_config (key, value) values ('speaking_sessions_per_day_testers', '10'::jsonb)
on conflict (key) do update set value = excluded.value;

commit;
