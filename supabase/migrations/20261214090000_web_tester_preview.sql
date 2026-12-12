-- Tester preview: modules that are not published yet (published = false)
-- are visible and usable for the addresses in web_testers only. For
-- everyone else nothing changes: they still see published modules only.
-- Used to try telc B2 and C1 on the live site before they are opened;
-- opening them later is "update web_exam_modules set published = true".
begin;

-- Is the signed-in user on the tester list? (no argument: nobody can ask about someone else)
create or replace function public.web_is_tester()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.web_testers t
      join auth.users u on lower(u.email) = t.email
     where u.id = auth.uid());
$$;
revoke all on function public.web_is_tester() from public, anon;
grant execute on function public.web_is_tester() to authenticated, service_role;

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
       and (m.published or public.web_is_tester())
       and public.web_gate_open()
       and (m.is_free or public.web_has_access(auth.uid(), m.provider, m.level))
  );
$$;

create or replace function public.web_catalog()
returns table (provider text, level text, exam_number int, module text,
               is_free boolean, locked boolean, published boolean,
               module_id uuid, attempt_id uuid, attempt_status text,
               last_score numeric, last_scored_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.provider, m.level, m.exam_number, m.module, m.is_free,
         not (m.is_free or public.web_has_access(auth.uid(), m.provider, m.level)),
         m.published, m.id,
         latest.id, latest.status, scored.score, scored.submitted_at
    from public.web_exam_modules m
    left join lateral (
      select a.id, a.status from public.web_attempts a
       where a.user_id = auth.uid() and a.module_id = m.id
       order by a.started_at desc limit 1) latest on true
    left join lateral (
      select a.score, a.submitted_at from public.web_attempts a
       where a.user_id = auth.uid() and a.module_id = m.id and a.status = 'scored'
       order by a.submitted_at desc nulls last limit 1) scored on true
   where (m.published or public.web_is_tester())
     and public.web_gate_open()
   order by m.provider, m.level, m.exam_number,
            array_position(array['lesen', 'sprachbausteine', 'hoeren', 'schreiben', 'sprechen'], m.module);
$$;

drop policy if exists web_exam_modules_read on public.web_exam_modules;
create policy web_exam_modules_read on public.web_exam_modules
  for select to authenticated
  using ((published or (select public.web_is_tester()))
         and (select public.web_gate_open())
         and (is_free or public.web_my_level_access(provider, level)));

commit;
