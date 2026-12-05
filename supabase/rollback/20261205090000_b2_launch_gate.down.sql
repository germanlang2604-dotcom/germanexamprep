-- Undoes 20261205090000_b2_launch_gate.sql. Drops only b2_ objects.
begin;
drop function if exists public.b2_my_access();
drop function if exists public.b2_access_for(uuid);
drop table if exists public.b2_testers;
drop table if exists public.b2_config;
commit;
