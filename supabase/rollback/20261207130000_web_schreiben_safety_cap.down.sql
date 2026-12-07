-- Undoes 20261207130000_web_schreiben_safety_cap.sql: back to 4 Schreiben
-- evaluations a day (testers 20).
begin;

update public.web_config set value = '4'::jsonb where key = 'evaluations_per_day';
update public.web_config set value = '20'::jsonb where key = 'evaluations_per_day_testers';

commit;
