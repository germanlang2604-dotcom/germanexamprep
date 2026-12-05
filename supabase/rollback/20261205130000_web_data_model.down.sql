-- Undoes 20261205130000_web_data_model.sql. Drops only the phase 2 web_
-- objects: tables first (their policies use the functions), then functions.
begin;
drop table if exists public.web_webhook_events;
drop table if exists public.web_usage;
drop table if exists public.web_attempts;
drop table if exists public.web_manual_grants;
drop table if exists public.web_subscriptions;
drop table if exists public.web_solutions;
drop table if exists public.web_exam_modules;
drop function if exists public.web_catalog();
drop function if exists public.web_can_use_module(uuid);
drop function if exists public.web_my_level_access(text, text);
drop function if exists public.web_gate_open();
drop function if exists public.web_has_access(uuid, text, text);
drop function if exists public.web_manual_grants_fill_user();
drop function if exists public.web_product_covers(text, text, text);
drop function if exists public.web_touch_updated_at();
delete from public.web_config where key = 'past_due_grace_days';
commit;
