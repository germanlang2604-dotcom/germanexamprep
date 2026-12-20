-- Web passes (December 2026): the web plans are sold as one-time passes
-- instead of subscriptions. A 7-day pass (plan 'weekly') or a 30-day pass
-- (plan 'monthly') is one payment through Creem and does not renew.
-- - web_passes: one row per paid order, written only by web-creem-webhook
--   through web_add_pass. A pass bought while another one is still running
--   starts when the running one ends, so buying again adds time.
-- - web_has_access and web_plan_for also count a running pass (no grace
--   days: a pass ends exactly at ends_at). A full refund or a dispute sets
--   revoked_at and ends the pass at once.
-- - Existing subscriptions (web_subscriptions) keep working as before.
begin;

create table public.web_passes (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  provider          text not null default 'creem' check (provider in ('creem')),
  creem_order_id    text not null unique,
  creem_customer_id text,
  product_id        text,
  plan              text not null check (plan in ('weekly', 'monthly')),
  days              int not null check (days between 1 and 366),
  starts_at         timestamptz not null,
  ends_at           timestamptz not null check (ends_at > starts_at),
  revoked_at        timestamptz,
  created_at        timestamptz not null default now()
);
create index web_passes_user on public.web_passes (user_id, ends_at);

alter table public.web_passes enable row level security;
revoke all on table public.web_passes from anon, authenticated;
grant select on table public.web_passes to authenticated;
create policy web_passes_read_own on public.web_passes
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Records a paid pass (idempotent per order). Starts now, or when the
-- user's last running pass ends. Server-side only (the webhook).
create or replace function public.web_add_pass(
  p_user_id uuid, p_order_id text, p_customer_id text, p_product_id text, p_plan text, p_days int)
returns public.web_passes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_row public.web_passes;
begin
  select * into v_row from public.web_passes where creem_order_id = p_order_id;
  if found then
    return v_row;
  end if;
  perform pg_advisory_xact_lock(hashtext('web_pass:' || p_user_id::text));
  select greatest(now(), coalesce(max(p.ends_at), now())) into v_start
    from public.web_passes p
   where p.user_id = p_user_id and p.revoked_at is null and p.ends_at > now();
  insert into public.web_passes (user_id, creem_order_id, creem_customer_id, product_id, plan, days, starts_at, ends_at)
  values (p_user_id, p_order_id, p_customer_id, p_product_id, p_plan, p_days, v_start, v_start + make_interval(days => p_days))
  on conflict (creem_order_id) do nothing
  returning * into v_row;
  if v_row.id is null then
    select * into v_row from public.web_passes where creem_order_id = p_order_id;
  end if;
  return v_row;
end;
$$;
revoke all on function public.web_add_pass(uuid, text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.web_add_pass(uuid, text, text, text, text, int) to service_role;

-- Web access of any user to a provider + level. Server-side only.
-- Same as before, plus (e) a running pass (every web exam).
create or replace function public.web_has_access(p_user_id uuid, p_provider text, p_level text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and (
    exists (
      select 1
        from public.web_subscriptions s
       where s.user_id = p_user_id
         and public.web_product_covers(s.product, p_provider, p_level)
         and (
               (s.status in ('active', 'trialing')
                and s.current_period_end + interval '3 days' > now())                -- (a)
            or (s.status = 'past_due' and s.grace_until > now())                    -- (b)
            or (s.status <> 'paused' and s.scheduled_cancel_at is not null
                and s.current_period_end > now())                                   -- (c)
         )
    )
    or exists (
      select 1
        from public.web_manual_grants g
       where (g.user_id = p_user_id
              or (g.user_id is null
                  and g.email = (select lower(u.email) from auth.users u where u.id = p_user_id)))
         and public.web_product_covers(g.product, p_provider, p_level)
         and (g.expires_at is null or g.expires_at > now())                         -- (d)
    )
    or exists (
      select 1
        from public.web_passes p
       where p.user_id = p_user_id and p.revoked_at is null
         and p.starts_at <= now() and p.ends_at > now()                             -- (e)
    )
  );
$$;
revoke all on function public.web_has_access(uuid, text, text) from public, anon, authenticated;
grant execute on function public.web_has_access(uuid, text, text) to service_role;

-- The user's paid plan: 'monthly' (monthly or yearly subscription, a
-- 30-day pass or a manual grant), 'weekly' (weekly subscription or a 7-day
-- pass), or null. Same active rules as web_has_access.
create or replace function public.web_plan_for(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.web_manual_grants g
       where (g.user_id = p_user_id
              or (g.user_id is null and g.email = (select lower(u.email) from auth.users u where u.id = p_user_id)))
         and (g.expires_at is null or g.expires_at > now())
    ) then 'monthly'
    when exists (
      select 1 from public.web_subscriptions s
       where s.user_id = p_user_id and s.billing_interval in ('month', 'year')
         and ((s.status in ('active', 'trialing') and s.current_period_end + interval '3 days' > now())
              or (s.status = 'past_due' and s.grace_until > now())
              or (s.status <> 'paused' and s.scheduled_cancel_at is not null and s.current_period_end > now()))
    ) then 'monthly'
    when exists (
      select 1 from public.web_passes p
       where p.user_id = p_user_id and p.plan = 'monthly' and p.revoked_at is null
         and p.starts_at <= now() and p.ends_at > now()
    ) then 'monthly'
    when exists (
      select 1 from public.web_subscriptions s
       where s.user_id = p_user_id
         and ((s.status in ('active', 'trialing') and s.current_period_end + interval '3 days' > now())
              or (s.status = 'past_due' and s.grace_until > now())
              or (s.status <> 'paused' and s.scheduled_cancel_at is not null and s.current_period_end > now()))
    ) then 'weekly'
    when exists (
      select 1 from public.web_passes p
       where p.user_id = p_user_id and p.revoked_at is null
         and p.starts_at <= now() and p.ends_at > now()
    ) then 'weekly'
    else null
  end;
$$;

-- Funnel: a pass counts as subscription_created (plan 'week' / 'month').
create or replace function public.web_events_pass()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into public.web_events (event, user_id, props)
    values ('subscription_created', new.user_id,
            public.web_event_props(jsonb_build_object('provider', new.provider,
              'plan', case new.plan when 'monthly' then 'month' else 'week' end, 'status', 'pass')));
  exception when others then
    null; -- never block a payment
  end;
  return null;
end;
$$;
revoke all on function public.web_events_pass() from public, anon, authenticated;
create trigger web_events_pass after insert on public.web_passes
  for each row execute function public.web_events_pass();

commit;
