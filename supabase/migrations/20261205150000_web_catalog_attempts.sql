-- Web exam app, phase 3: what the panel and the exam screen need.
--
-- web_catalog() also returns the module id and the user's latest attempt per
-- module (status, id, latest score), so the panel can show Not started /
-- In progress / Done with one call. It still never returns content.
-- web_now() gives the database clock so the exam timer does not depend on
-- the user's computer clock (attempts start at the server's now()).

begin;

drop function if exists public.web_catalog();
create function public.web_catalog()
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
revoke all on function public.web_catalog() from public, anon;
grant execute on function public.web_catalog() to authenticated, service_role;

create or replace function public.web_now()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select now(); $$;
revoke all on function public.web_now() from public, anon;
grant execute on function public.web_now() to authenticated, service_role;

commit;
