-- Schreiben has no daily limit, as in the mobile app. The evaluation quota
-- (web_take_usage 'evaluations') stays only as a safety cap against abuse,
-- high enough that normal use never reaches it and never shown to users.
begin;

update public.web_config set value = '30'::jsonb where key = 'evaluations_per_day';
update public.web_config set value = '50'::jsonb where key = 'evaluations_per_day_testers';

commit;
