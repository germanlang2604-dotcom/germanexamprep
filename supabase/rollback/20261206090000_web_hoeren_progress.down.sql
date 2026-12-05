-- Undoes 20261206090000_web_hoeren_progress.sql.
begin;
drop trigger if exists web_attempts_keep_hoeren_order on public.web_attempts;
drop function if exists public.web_attempts_keep_hoeren_order();
alter table public.web_attempts drop column if exists progress;
commit;
