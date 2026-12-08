-- As in the mobile app there is no "continue where you left off": an exam
-- always starts again from Lesen, and leaving it throws the answers away.
-- web_abandon_attempts() deletes the caller's unfinished attempts (status
-- in_progress); the app calls it when an exam starts, when the candidate
-- leaves it and when a page of an exam is opened without the exam having
-- been started in this browser tab (reload, bookmark). Handed-in attempts
-- (submitted, scored) are kept. Speaking sessions already taken stay taken
-- (web_usage), as in the mobile app.
begin;

create function public.web_abandon_attempts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  delete from public.web_attempts
   where user_id = auth.uid() and status = 'in_progress';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.web_abandon_attempts() from public, anon;
grant execute on function public.web_abandon_attempts() to authenticated, service_role;

-- Unfinished attempts from before this change would otherwise be resumed.
delete from public.web_attempts where status = 'in_progress';

commit;
