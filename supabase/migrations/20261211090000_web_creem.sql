-- Creem (creem.io, Merchant of Record) as a second payment provider, chosen
-- by web_config 'payment_provider' ('creem' or 'paddle'). The Paddle code
-- stays: switching back is one config value.
-- - web_subscriptions keeps one row per subscription of either provider:
--   provider 'paddle' rows carry paddle_subscription_id / paddle_customer_id,
--   provider 'creem' rows creem_subscription_id / creem_customer_id. Access
--   and the daily limits (web_has_access, web_plan_for) read only status,
--   billing_interval and the period dates, so they work for both.
-- - web-checkout reads payment_provider to open the right checkout; the
--   customer portal follows the provider of the user's own subscription.
begin;

alter table public.web_subscriptions
  add column provider text not null default 'paddle' check (provider in ('paddle', 'creem')),
  add column creem_subscription_id text unique,
  add column creem_customer_id text,
  alter column paddle_subscription_id drop not null,
  add constraint web_subscriptions_provider_id check (
    (provider = 'paddle' and paddle_subscription_id is not null and creem_subscription_id is null)
    or (provider = 'creem' and creem_subscription_id is not null and paddle_subscription_id is null));

insert into public.web_config (key, value) values ('payment_provider', '"creem"'::jsonb)
on conflict (key) do update set value = excluded.value;

commit;
