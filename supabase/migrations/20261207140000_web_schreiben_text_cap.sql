-- Schreiben safety cap in the database: the app saves the texts straight
-- into web_attempts.texts while the candidate writes (autosave), so the
-- database refuses very large texts too. The caps per Teil
-- (_shared/schreiben_limits.js: at most 5600 characters, C1 Teil 1) are far
-- below this bound: 40 000 bytes for both texts together (umlauts and JSON
-- escapes take more than one byte).
begin;

alter table public.web_attempts
  add constraint web_attempts_texts_size check (texts is null or octet_length(texts::text) <= 40000);

commit;
