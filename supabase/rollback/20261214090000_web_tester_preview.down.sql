-- Undoes 20261214090000_web_tester_preview.sql: unpublished modules are hidden from testers again.
begin;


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
   where m.published
     and public.web_gate_open()
   order by m.provider, m.level, m.exam_number,
            array_position(array['lesen', 'sprachbausteine', 'hoeren', 'schreiben', 'sprechen'], m.module);
$$;

drop policy if exists web_exam_modules_read on public.web_exam_modules;
create policy web_exam_modules_read on public.web_exam_modules
  for select to authenticated
  using (published
         and (select public.web_gate_open())
         and (is_free or public.web_my_level_access(provider, level)));

drop function if exists public.web_is_tester();

commit;
