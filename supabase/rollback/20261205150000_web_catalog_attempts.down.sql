-- Undoes 20261205150000_web_catalog_attempts.sql: web_catalog() as in phase 2.
begin;
drop function if exists public.web_now();
drop function if exists public.web_catalog();
create function public.web_catalog()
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
commit;
