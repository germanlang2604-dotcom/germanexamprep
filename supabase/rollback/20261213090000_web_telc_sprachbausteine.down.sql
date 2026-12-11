-- Undoes 20261213090000_web_telc_sprachbausteine.sql (Sprachbausteine modules are removed first).
begin;

delete from public.web_exam_modules where module = 'sprachbausteine';
alter table public.web_exam_modules drop constraint if exists web_exam_modules_module_check;
alter table public.web_exam_modules add constraint web_exam_modules_module_check
  check (module in ('lesen', 'hoeren', 'schreiben', 'sprechen'));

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
            array_position(array['lesen', 'hoeren', 'schreiben', 'sprechen'], m.module);
$$;

commit;
