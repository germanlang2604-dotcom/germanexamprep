-- Undoes 20261215090000_web_events.sql: removes the funnel events, their
-- triggers, functions and summary views (the measured rows are lost).
begin;
drop view if exists public.web_funnel_exams;
drop view if exists public.web_funnel_weekly;
drop view if exists public.web_funnel_daily;
drop trigger if exists web_events_subscription on public.web_subscriptions;
drop trigger if exists web_events_attempt_done on public.web_attempts;
drop trigger if exists web_events_attempt_insert on public.web_attempts;
drop function if exists public.web_events_subscription();
drop function if exists public.web_events_attempt();
drop function if exists public.web_track(text, jsonb);
drop table if exists public.web_events;
drop function if exists public.web_event_props(jsonb);
drop function if exists public.web_events_internal();
commit;
