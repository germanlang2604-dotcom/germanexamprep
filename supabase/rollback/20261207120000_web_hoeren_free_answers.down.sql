-- Undoes 20261207120000_web_hoeren_free_answers.sql: answers of Teile before
-- progress.teil are fixed again (the function as in 20261206090000).
begin;

create or replace function public.web_attempts_keep_hoeren_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb;
  old_teil int;
  new_teil int;
  item record;
begin
  if old.status <> 'in_progress' or new.status <> 'in_progress' then
    return new;
  end if;
  select m.content into c from public.web_exam_modules m where m.id = new.module_id;
  if c is null or c->>'type' is distinct from 'hoeren' then
    return new;
  end if;
  if jsonb_typeof(new.progress) <> 'object'
     or (new.progress ? 'teil' and jsonb_typeof(new.progress->'teil') <> 'number') then
    raise exception 'progress must be {"teil": n}' using errcode = '22023';
  end if;
  old_teil := coalesce((old.progress->>'teil')::int, 1);
  new_teil := coalesce((new.progress->>'teil')::int, 1);
  if new_teil < old_teil then
    raise exception 'Hören: a finished Teil cannot be opened again' using errcode = '23514';
  end if;
  if new_teil > jsonb_array_length(c->'parts') then
    raise exception 'Hören: no Teil %', new_teil using errcode = '23514';
  end if;
  for item in select key, value from jsonb_each(coalesce(c->'itemTeil', '{}'::jsonb)) loop
    if (item.value)::int < old_teil and (new.answers->item.key) is distinct from (old.answers->item.key) then
      raise exception 'Hören: answers of a finished Teil cannot change' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.web_attempts_keep_hoeren_order() from public, anon, authenticated;

commit;
