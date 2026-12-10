-- Undoes 20261212090000_web_tester_speaking_quota.sql: back to 3 Sprechen sessions a day for testers.
update public.web_config set value = '3'::jsonb where key = 'speaking_sessions_per_day_testers';
