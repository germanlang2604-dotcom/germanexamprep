-- Undoes 20261211090000_web_creem.sql. Creem subscription rows are removed
-- first (Paddle rows only fit the old table).
begin;

delete from public.web_subscriptions where provider = 'creem';
alter table public.web_subscriptions
  drop constraint web_subscriptions_provider_id,
  drop column creem_customer_id,
  drop column creem_subscription_id,
  drop column provider,
  alter column paddle_subscription_id set not null;
delete from public.web_config where key = 'payment_provider';

commit;
