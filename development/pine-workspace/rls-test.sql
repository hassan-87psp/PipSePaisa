-- Disposable PostgreSQL only. Emulates Supabase auth functions; never run on live DB.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid(),auth.jwt() to authenticated,anon;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
\ir ../../supabase/sql/520_private_pine_scripts.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into public.psp_private_pine_scripts(id,name,source,pine_version) values ('10000000-0000-0000-0000-000000000001','A','//@version=6',6);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
insert into public.psp_private_pine_scripts(id,name,source,pine_version) values ('10000000-0000-0000-0000-000000000002','B','//@version=5',5);
do $$ begin
  if (select count(*) from public.psp_private_pine_scripts)<>1 or exists(select 1 from public.psp_private_pine_scripts where name='A') then raise exception 'cross-account read'; end if;
  update public.psp_private_pine_scripts set name='stolen' where id='10000000-0000-0000-0000-000000000001';
  if found then raise exception 'cross-account update'; end if;
  delete from public.psp_private_pine_scripts where id='10000000-0000-0000-0000-000000000001';
  if found then raise exception 'cross-account delete'; end if;
  begin
    insert into public.psp_private_pine_scripts(user_id,name,source,pine_version) values('00000000-0000-0000-0000-000000000001','spoof','//@version=6',6);
    raise exception 'spoof accepted';
  exception when insufficient_privilege then null; end;
  begin
    update public.psp_private_pine_scripts set user_id='00000000-0000-0000-0000-000000000001' where name='B';
    raise exception 'ownership transfer accepted';
  exception when insufficient_privilege then null; end;
  update public.psp_private_pine_scripts set name='B edited' where name='B';
  if not found then raise exception 'own update denied'; end if;
end $$;
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
do $$ begin if exists(select 1 from public.psp_private_pine_scripts) then raise exception 'anonymous auth read'; end if; end $$;
select set_config('request.jwt.claims','{}',false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin
 if (select count(*) from public.psp_private_pine_scripts where name='A')<>1 then raise exception 'original row missing'; end if;
 delete from public.psp_private_pine_scripts where name='A';
 if not found then raise exception 'own delete denied'; end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform * from public.psp_private_pine_scripts; raise exception 'anon read accepted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select 'PASS: SQL ownership boundaries (emulated claims)' as result;
