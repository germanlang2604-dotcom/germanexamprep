-- Undoes 20261208120000_web_abandon_attempts.sql (the deleted unfinished
-- attempts are not restored).
begin;
drop function if exists public.web_abandon_attempts();
commit;
