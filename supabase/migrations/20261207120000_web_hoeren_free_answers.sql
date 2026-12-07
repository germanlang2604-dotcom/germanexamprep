-- Hören navigation as in the mobile app: the tasks of every Teil can be
-- answered at any time (also Teile before the one reached). The Teil
-- reached (progress.teil, whose recording a reload plays again) still only
-- moves forward.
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
    raise exception 'Hören: the Teil reached cannot go back' using errcode = '23514';
  end if;
  if new_teil > jsonb_array_length(c->'parts') then
    raise exception 'Hören: no Teil %', new_teil using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.web_attempts_keep_hoeren_order() from public, anon, authenticated;

commit;
