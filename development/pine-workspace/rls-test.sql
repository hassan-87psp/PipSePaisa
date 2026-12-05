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
do $$ begin
 update public.psp_private_pine_scripts set source='//@version=6'||chr(10)||'// '||repeat('x',120224) where name='A';
 if not found then raise exception 'large source rejected'; end if;
 begin
 update public.psp_private_pine_scripts set source=repeat('x',262145) where name='A';
 raise exception 'oversize accepted'; exception when check_violation then null; end;
end $$;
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
  update public.psp_private_pine_scripts set display_settings='{"lineColor":"#2468ac","lineWidth":4}' where name='B';
  if not found then raise exception 'own settings update denied'; end if;
  begin
    update public.psp_private_pine_scripts set display_settings='{"lineColor":"red","lineWidth":99}' where name='B';
    raise exception 'invalid settings accepted';
  exception when check_violation then null; end;
  update public.psp_private_pine_scripts set display_settings='{"lineColor":"#000000","lineWidth":1}' where name='A';
  if found then raise exception 'cross-account settings update'; end if;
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

\ir ../../supabase/sql/521_private_chart_drawings.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into public.psp_private_chart_drawings(symbol,resolution,drawings) values('XAUUSD','1','[{"id":"owner-a"}]');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$ begin
 if exists(select 1 from public.psp_private_chart_drawings) then raise exception 'cross-account drawing read'; end if;
 update public.psp_private_chart_drawings set drawings='[]';
 if found then raise exception 'cross-account drawing update'; end if;
 delete from public.psp_private_chart_drawings;
 if found then raise exception 'cross-account drawing delete'; end if;
 begin
 insert into public.psp_private_chart_drawings(user_id,symbol,resolution) values('00000000-0000-0000-0000-000000000001','EURUSD','1');
 raise exception 'drawing spoof accepted'; exception when insufficient_privilege then null; end;
end $$;
insert into public.psp_private_chart_drawings(symbol,resolution) values('XAUUSD','1');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin if (select drawings->0->>'id' from public.psp_private_chart_drawings where symbol='XAUUSD' and resolution='1') is distinct from 'owner-a' then raise exception 'drawing owner restore failed'; end if; end $$;
reset role;
set role anon;
do $$ begin begin perform * from public.psp_private_chart_drawings; raise exception 'anon drawing read accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
select 'PASS: private drawing RLS boundaries' as result;
