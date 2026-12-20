-- Undoes 20261220090000_web_passes.sql: removes the passes and gives
-- web_has_access and web_plan_for back their earlier definitions.
begin;

drop trigger if exists web_events_pass on public.web_passes;
drop function if exists public.web_events_pass();
drop function if exists public.web_add_pass(uuid, text, text, text, text, int);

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
               -- (a) Paddle keeps current_period_end up to date through the
               -- webhook; if updates stop arriving, access still ends 3 days
               -- after the last known period end (null counts as ended).
               (s.status in ('active', 'trialing')
                and s.current_period_end + interval '3 days' > now())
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
  );
$$;
revoke all on function public.web_has_access(uuid, text, text) from public, anon, authenticated;
grant execute on function public.web_has_access(uuid, text, text) to service_role;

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
      select 1 from public.web_subscriptions s
       where s.user_id = p_user_id
         and ((s.status in ('active', 'trialing') and s.current_period_end + interval '3 days' > now())
              or (s.status = 'past_due' and s.grace_until > now())
              or (s.status <> 'paused' and s.scheduled_cancel_at is not null and s.current_period_end > now()))
    ) then 'weekly'
    else null
  end;
$$;

drop table if exists public.web_passes;

commit;
