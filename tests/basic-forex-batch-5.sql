create table public.course_enrollments(id integer generated always as identity primary key,user_id uuid,course_key text,course_name text,course_type text,price numeric,currency text,course_segment text,psp_batch_key text,enrollment_status text,created_at timestamptz,updated_at timestamptz,payment_status text,access_granted_at timestamptz);
create table public.psp_lead_assignments(id integer generated always as identity primary key,enrollment_id integer,course_batch_key text,course_name text,team_member_id integer);
create table public.psp_ad_submissions_v259(enrollment_id integer,course_batch_key text);
create function public.psp_user_registration_at_v205(uuid,timestamptz) returns timestamptz language sql immutable as 'select $2';
insert into public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,course_segment,psp_batch_key,enrollment_status,created_at,payment_status,access_granted_at)
select md5(i::text)::uuid,case when i<7 then 'basic' else 'basic-b2' end,'Basic Forex Course — Batch 4','free',0,'USD','batch2','basic_b4','enrolled',timestamptz '2026-11-13 00:00:00+08' + i*interval '1 minute','not_required',timestamptz '2026-11-13 00:00:00+08' from generate_series(0,82) i;
insert into public.psp_lead_assignments(enrollment_id,course_batch_key,course_name,team_member_id)
select id,'basic_b4',course_name,42 from public.course_enrollments;
insert into public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,course_segment,psp_batch_key,enrollment_status,created_at,payment_status,access_granted_at)
values (md5('previous')::uuid,'basic','Basic Forex Course — Batch 4','free',0,'USD','batch2','basic_b4','enrolled','2026-11-12 23:59:59+08','not_required','2026-11-12 23:59:59+08'),
(md5('fundamental')::uuid,'fundamental','Fundamental Forex Course — Batch 3','free',0,'USD','fundamental','fundamental_b3','enrolled','2026-11-13 00:00:00+08','not_required','2026-11-13 00:00:00+08');
-- Add the real finalizer as a trigger before exercising the movement. It is replaced by the migration.
create function public.psp_course_segment_finalize_v205() returns trigger language plpgsql as $$begin return new; end$$;
create trigger zz_psp_course_segment_finalize_v205 before insert or update on public.course_enrollments for each row execute function public.psp_course_segment_finalize_v205();
\ir ../supabase/migrations/20261222133000_basic_forex_batch_5.sql
create trigger trg_psp_set_free_course_batch_v248 before insert on public.course_enrollments for each row execute function public.psp_set_free_course_batch_v248();
do $$
begin
  if (select count(*) from public.course_enrollments where psp_batch_key='basic_b5')<>83 then raise exception 'Batch 5 move count'; end if;
  if (select count(*) from public.psp_lead_assignments where course_batch_key='basic_b5' and team_member_id=42)<>83 then raise exception 'Team assignments'; end if;
  if (select count(*) from public.course_enrollments where psp_batch_key='basic_b4')<>1 then raise exception 'Earlier cohort moved'; end if;
  if (select count(*) from public.course_enrollments where psp_batch_key='fundamental_b3')<>1 then raise exception 'Fundamental altered'; end if;
end $$;
insert into public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,enrollment_status,created_at)
values (md5('future')::uuid,'basic','Basic Forex Course','free',0,'USD','enrolled','2026-12-23 00:00:00+08');
do $$
begin
  if not exists(select 1 from public.course_enrollments where user_id=md5('future')::uuid and psp_batch_key='basic_b5' and course_name='Basic Forex Course — Batch 5') then raise exception 'New intake did not enter Batch 5'; end if;
  begin
    insert into public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,enrollment_status,created_at)
    values (md5('future')::uuid,'basic-b2','Basic Forex Course','free',0,'USD','enrolled','2026-12-23 00:01:00+08');
    raise exception 'Duplicate accepted';
  exception when unique_violation then null; end;
end $$;
