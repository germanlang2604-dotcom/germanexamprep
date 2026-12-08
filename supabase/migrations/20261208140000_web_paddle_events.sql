-- Paddle webhook (web-paddle-webhook): the time of the newest event applied
-- to a subscription, so that an older event delivered late cannot
-- overwrite a newer state.
begin;
alter table public.web_subscriptions add column last_event_at timestamptz;
commit;
