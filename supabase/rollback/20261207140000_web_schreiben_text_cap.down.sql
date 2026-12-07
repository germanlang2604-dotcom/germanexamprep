-- Undoes 20261207140000_web_schreiben_text_cap.sql.
begin;
alter table public.web_attempts drop constraint if exists web_attempts_texts_size;
commit;
