-- Phase 4 (Hören): the Teil a Hören attempt has reached is kept on the
-- attempt, so a reload starts again at the beginning of that Teil.
--
-- web_attempts.progress: {"teil": n}. Clients may update it (like answers)
-- while the attempt is in progress. For Hören modules a trigger keeps the
-- official order: the Teil can only move forward, and answers of finished
-- Teile (before progress.teil) can no longer change. The Teil of each item
-- comes from the module content (content.itemTeil, no answers there).
begin;

alter table public.web_attempts add column progress jsonb not null default '{}'::jsonb;
grant update (progress) on table public.web_attempts to authenticated;

create function public.web_attempts_keep_hoeren_order()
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
  -- Only edits of attempts in progress; web-submit's scoring update is free.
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

create trigger web_attempts_keep_hoeren_order before update of answers, progress on public.web_attempts
  for each row execute function public.web_attempts_keep_hoeren_order();

commit;
