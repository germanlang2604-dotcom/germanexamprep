-- Undoes 20261208140000_web_paddle_events.sql.
begin;
alter table public.web_subscriptions drop column if exists last_event_at;
commit;
