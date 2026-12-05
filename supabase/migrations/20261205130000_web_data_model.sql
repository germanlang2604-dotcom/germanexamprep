-- Web exam app, phase 2: data model and row-level security.
--
-- Principles
-- - Exam content and answers are protected on the server from the start.
--   The mobile app's `exams` table and Edge Functions are not used by the web.
-- - An exam module is identified by provider + level + exam_number + module.
-- - Access ("web access") comes from a subscription or a manual grant whose
--   product covers the level: 'all', '<provider>_all' or '<provider>_<level>'
--   (e.g. 'goethe_b2'). One subscription for everything and one per level are
--   both possible; phase 7 decides which products exist.
-- - The phase 1 launch gate applies everywhere: while web_config.launched is
--   false, only verified testers can read content, free modules included.
-- - Clients never write scores, solutions, subscriptions, usage or webhook
--   data; Edge Functions do that with the service role.
--
-- Supabase gives anon/authenticated full rights on new tables and functions
-- by default, so every object below revokes them and grants back only what
-- is listed.

begin;

-- ---------------------------------------------------------------- helpers

create or replace function public.web_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.web_touch_updated_at() from public, anon, authenticated;

-- Does a product cover this provider + level?
create or replace function public.web_product_covers(p_product text, p_provider text, p_level text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_product = 'all'
      or p_product = p_provider || '_all'
      or p_product = p_provider || '_' || p_level;
$$;
revoke all on function public.web_product_covers(text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- 1. modules

create table public.web_exam_modules (
  id          uuid primary key default gen_random_uuid(),
  provider    text not null check (provider in ('goethe', 'telc')),
  level       text not null check (level in ('a1', 'a2', 'b1', 'b2', 'c1', 'c2')),
  exam_number int  not null check (exam_number between 1 and 99),
  module      text not null check (module in ('lesen', 'hoeren', 'schreiben', 'sprechen')),
  -- The only source of free previews (e.g. Goethe B2 exam 1 lesen + hoeren).
  is_free     boolean not null default false,
  published   boolean not null default false,
  -- What the user sees: tasks, texts, options. Never answers. A cheap guard
  -- rejects the top-level keys that answer data uses in web_solutions.
  content     jsonb not null default '{}'::jsonb
              check (not (content ?| array['answers', 'solutions', 'evidence', 'transcripts', 'expectations', 'answerFacts'])),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (provider, level, exam_number, module)
);
comment on table public.web_exam_modules is 'Web exam modules (provider, level, exam_number, module). content holds no answers.';
create trigger web_exam_modules_touch before update on public.web_exam_modules
  for each row execute function public.web_touch_updated_at();

-- ---------------------------------------------------------------- 2. solutions

create table public.web_solutions (
  module_id  uuid primary key references public.web_exam_modules (id) on delete cascade,
  -- answers, evidence, transcripts, wordCounts; Schreiben expectations;
  -- Sprechen partner script, answerFacts, fallbackQuestions, partnerArguments.
  solutions  jsonb not null,
  updated_at timestamptz not null default now()
);
comment on table public.web_solutions is 'Answers and grading data. No policies: only the service role (Edge Functions) reads it.';
create trigger web_solutions_touch before update on public.web_solutions
  for each row execute function public.web_touch_updated_at();

-- ---------------------------------------------------------------- 3. subscriptions

create table public.web_subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  paddle_subscription_id text not null unique,
  paddle_customer_id     text,
  product                text not null check (product ~ '^(all|[a-z]+_(all|[abc][12]))$'),
  price_id               text,
  billing_interval       text check (billing_interval in ('day', 'week', 'month', 'year')),
  status                 text not null check (status in ('active', 'trialing', 'past_due', 'paused', 'canceled')),
  current_period_end     timestamptz,
  scheduled_cancel_at    timestamptz,
  -- Set by the webhook when the subscription becomes past_due:
  -- past_due_since = event time, grace_until = past_due_since + grace days
  -- (web_config 'past_due_grace_days'). Cleared when it is active again.
  past_due_since         timestamptz,
  grace_until            timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index web_subscriptions_user on public.web_subscriptions (user_id);
create trigger web_subscriptions_touch before update on public.web_subscriptions
  for each row execute function public.web_touch_updated_at();

insert into public.web_config (key, value)
values ('past_due_grace_days', '7'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------- 4. manual grants

create table public.web_manual_grants (
  id         uuid primary key default gen_random_uuid(),
  email      text not null check (email = lower(btrim(email)) and position('@' in email) > 1),
  user_id    uuid references auth.users (id) on delete cascade,
  product    text not null check (product ~ '^(all|[a-z]+_(all|[abc][12]))$'),
  expires_at timestamptz,          -- null: no end date
  note       text,
  created_at timestamptz not null default now()
);
comment on table public.web_manual_grants is 'Access given by hand (dashboard/SQL). Matched by user_id, or by email for people who sign up later.';
create index web_manual_grants_user on public.web_manual_grants (user_id);
create index web_manual_grants_email on public.web_manual_grants (email);

create or replace function public.web_manual_grants_fill_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    select u.id into new.user_id from auth.users u where lower(u.email) = new.email limit 1;
  end if;
  return new;
end;
$$;
revoke all on function public.web_manual_grants_fill_user() from public, anon, authenticated;
create trigger web_manual_grants_fill_user before insert or update on public.web_manual_grants
  for each row execute function public.web_manual_grants_fill_user();

-- ---------------------------------------------------------------- 5. attempts

create table public.web_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  module_id    uuid not null references public.web_exam_modules (id) on delete restrict,
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  answers      jsonb not null default '{}'::jsonb,
  texts        jsonb,              -- Schreiben
  transcript   jsonb,              -- Sprechen (written by Edge Functions)
  raw_score    numeric,
  score        numeric,
  criteria     jsonb,
  feedback     jsonb,
  status       text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'scored'))
);
create index web_attempts_user_module on public.web_attempts (user_id, module_id);
-- At most one attempt in progress per user and module.
create unique index web_attempts_one_in_progress on public.web_attempts (user_id, module_id)
  where status = 'in_progress';

-- ---------------------------------------------------------------- 6. usage

create table public.web_usage (
  user_id           uuid not null references auth.users (id) on delete cascade,
  day               date not null default current_date,
  evaluations       int not null default 0,
  speaking_sessions int not null default 0,
  tts_chars         int not null default 0,
  primary key (user_id, day)
);

-- ---------------------------------------------------------------- 7. webhook events

create table public.web_webhook_events (
  event_id    text primary key,
  type        text not null,
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- access functions

-- Web access of any user to a provider + level. Server-side only.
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

-- Launch gate for the signed-in user: verified and (launched or tester).
create or replace function public.web_gate_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
     and coalesce((public.web_access_for(auth.uid()) ->> 'allowed')::boolean, false);
$$;
revoke all on function public.web_gate_open() from public, anon;
grant execute on function public.web_gate_open() to authenticated, service_role;

-- Signed-in user's access to a level (used by policies; no user id argument,
-- so nobody can ask about someone else).
create or replace function public.web_my_level_access(p_provider text, p_level text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.web_has_access(auth.uid(), p_provider, p_level);
$$;
revoke all on function public.web_my_level_access(text, text) from public, anon;
grant execute on function public.web_my_level_access(text, text) to authenticated, service_role;

-- May the signed-in user work on this module (gate + published + free/access)?
create or replace function public.web_can_use_module(p_module_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.web_exam_modules m
     where m.id = p_module_id
       and m.published
       and public.web_gate_open()
       and (m.is_free or public.web_has_access(auth.uid(), m.provider, m.level))
  );
$$;
revoke all on function public.web_can_use_module(uuid) from public, anon;
grant execute on function public.web_can_use_module(uuid) to authenticated, service_role;

-- Panel list: what the user can see, with a lock flag. Never returns content.
create or replace function public.web_catalog()
returns table (provider text, level text, exam_number int, module text,
               is_free boolean, locked boolean, published boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.provider, m.level, m.exam_number, m.module, m.is_free,
         not (m.is_free or public.web_has_access(auth.uid(), m.provider, m.level)),
         m.published
    from public.web_exam_modules m
   where m.published
     and public.web_gate_open()
   order by m.provider, m.level, m.exam_number,
            array_position(array['lesen', 'hoeren', 'schreiben', 'sprechen'], m.module);
$$;
revoke all on function public.web_catalog() from public, anon;
grant execute on function public.web_catalog() to authenticated, service_role;

-- ---------------------------------------------------------------- privileges + RLS

alter table public.web_exam_modules   enable row level security;
alter table public.web_solutions      enable row level security;
alter table public.web_subscriptions  enable row level security;
alter table public.web_manual_grants  enable row level security;
alter table public.web_attempts       enable row level security;
alter table public.web_usage          enable row level security;
alter table public.web_webhook_events enable row level security;

revoke all on table public.web_exam_modules, public.web_solutions, public.web_subscriptions,
                    public.web_manual_grants, public.web_attempts, public.web_usage,
                    public.web_webhook_events
  from anon, authenticated;

-- 1. modules: read only, through the policy below.
grant select on table public.web_exam_modules to authenticated;
create policy web_exam_modules_read on public.web_exam_modules
  for select to authenticated
  using (published
         and (select public.web_gate_open())
         and (is_free or public.web_my_level_access(provider, level)));

-- 2. solutions, 4. manual grants, 7. webhook events: no client access at all.

-- 3. subscriptions: own rows, read only.
grant select on table public.web_subscriptions to authenticated;
create policy web_subscriptions_read_own on public.web_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 5. attempts: clients may read their own attempts (always), create an
-- attempt (module + answers/texts) and edit answers/texts while it is in
-- progress; creating and editing need access to the module. Column privileges keep
-- started_at, status, scores, criteria, feedback, transcript and
-- submitted_at server-only.
grant select on table public.web_attempts to authenticated;
grant insert (module_id, answers, texts) on table public.web_attempts to authenticated;
grant update (answers, texts) on table public.web_attempts to authenticated;

-- Own attempts and results stay visible after access ends; module content
-- itself stays locked (web_exam_modules policy).
create policy web_attempts_read_own on public.web_attempts
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy web_attempts_insert_own on public.web_attempts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.web_can_use_module(module_id));
create policy web_attempts_update_own_in_progress on public.web_attempts
  for update to authenticated
  using (user_id = (select auth.uid()) and status = 'in_progress')
  with check (user_id = (select auth.uid()) and status = 'in_progress'
              and public.web_can_use_module(module_id));

-- 6. usage: own rows, read only.
grant select on table public.web_usage to authenticated;
create policy web_usage_read_own on public.web_usage
  for select to authenticated
  using (user_id = (select auth.uid()));

commit;
