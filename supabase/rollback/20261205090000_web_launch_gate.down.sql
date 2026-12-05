-- Undoes 20261205090000_web_launch_gate.sql. Drops only web_ objects.
begin;
drop function if exists public.web_my_access();
drop function if exists public.web_access_for(uuid);
drop table if exists public.web_testers;
drop table if exists public.web_config;
commit;
