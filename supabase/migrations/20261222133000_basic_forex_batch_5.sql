-- Batch 5 cutoff is 13 November 2026 inclusive, Malaysia time.
-- Apply atomically after coordinating the matching web release.
set local lock_timeout = '5s';
set local statement_timeout = '45s';
select set_config('request.jwt.claim.role','service_role',true);

lock table public.course_enrollments in share row exclusive mode;
lock table public.psp_lead_assignments in share row exclusive mode;

create temporary table psp_batch5_move_snapshot on commit drop as
select e.id, e.user_id, to_jsonb(e)-'psp_batch_key'-'course_name'-'updated_at' as unchanged
from public.course_enrollments e
where e.psp_batch_key='basic_b4'
  and e.course_key in ('basic','basic-b2')
  and e.course_type='free'
  and e.enrollment_status='enrolled'
  and e.created_at >= timestamptz '2026-11-13 00:00:00+08';

create temporary table psp_batch5_assignment_snapshot on commit drop as
select a.id, to_jsonb(a)-'course_batch_key'-'course_name' as unchanged
from public.psp_lead_assignments a join psp_batch5_move_snapshot s on s.id=a.enrollment_id;

do $guard$
begin
  if (select count(*) from psp_batch5_move_snapshot) < 83
     or exists(select 1 from psp_batch5_move_snapshot where user_id is null)
     or (select count(*) from psp_batch5_move_snapshot) <>
        (select count(distinct user_id) from psp_batch5_move_snapshot)
     or exists(select 1 from public.course_enrollments where psp_batch_key='basic_b5')
     or (select count(*) from psp_batch5_assignment_snapshot) <>
        (select count(*) from psp_batch5_move_snapshot)
     or exists(select 1 from public.psp_ad_submissions_v259 a
       join psp_batch5_move_snapshot s on s.id=a.enrollment_id)
  then raise exception 'Batch 5 preflight changed; no records moved'; end if;
end
$guard$;

CREATE OR REPLACE FUNCTION public.psp_set_free_course_batch_v248()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_text text;
  v_course_key text;
  v_enrollment_date date;
BEGIN
  v_course_key := lower(replace(trim(coalesce(new.course_key,'')),'_','-'));
  IF coalesce(new.course_type,'')='paid'
    OR coalesce(new.price,0)>0
    OR v_course_key IN ('advanced','advance-fundamental','advanced-fundamental') THEN
    new.psp_batch_key := NULL;
    RETURN new;
  END IF;
  v_text := lower(coalesce(new.course_key,'')||' '||coalesce(new.course_name,''));
  v_enrollment_date := (coalesce(new.created_at,now()) AT TIME ZONE 'Asia/Karachi')::date;
  IF v_enrollment_date >= DATE '2026-10-14' THEN
    IF v_course_key IN ('fundamental','fundamental-b2','fundamental-b3')
       OR (v_text LIKE '%fundamental%' AND v_text NOT LIKE '%advance%') THEN
      new.psp_batch_key := 'fundamental_b3';
      new.course_name := 'Fundamental Forex Course — Batch 3';
      RETURN new;
    ELSIF v_course_key IN ('basic','basic-b1','basic-b2','basic-b3','basic-b4','basic-b5')
       OR v_text LIKE '%basic forex%' OR v_text LIKE '%free course%' THEN
      IF coalesce(new.created_at,now()) >= timestamptz '2026-11-13 00:00:00+08' THEN
        new.psp_batch_key := 'basic_b5';
        new.course_name := 'Basic Forex Course — Batch 5';
      ELSE
        new.psp_batch_key := 'basic_b4';
        new.course_name := 'Basic Forex Course — Batch 4';
      END IF;
      RETURN new;
    END IF;
  END IF;
  IF NULLIF(trim(coalesce(new.psp_batch_key,'')),'') IS NOT NULL THEN
    RETURN new;
  END IF;
  IF v_text LIKE '%fundamental%' AND v_text NOT LIKE '%advance%'
     AND v_text NOT LIKE '%advanced%' THEN
    new.psp_batch_key := 'fundamental_b2';
  ELSIF v_text LIKE '%basic%' OR v_text LIKE '%free course%' THEN
    new.psp_batch_key := 'basic_b3';
  END IF;
  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION public.psp_course_segment_finalize_v205()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  k text:=lower(replace(btrim(coalesce(new.course_key,'')),'_','-'));
  n text:=lower(btrim(coalesce(new.course_name,'')));
  reg_at timestamptz;
begin
  if k in ('advance-fundamental','advanced-fundamental')
     or n in ('advance fundamental','advance fundamental trading course','advanced fundamental','advanced fundamental trading course') then
    new.course_segment:='advance_fundamental';
  elsif k='fundamental' or n='fundamental forex course' or new.course_segment='fundamental' then
    new.course_segment:='fundamental';
  elsif k in ('advanced','advanced-course','advance-course')
     or n in ('advanced forex course','advance forex course','advance course','advanced course')
     or new.course_segment='advanced' then
    new.course_segment:='advanced';
  elsif k in ('basic','basic-b1','basic-batch-1','basic-b2','basic-batch-2','basic-b3','basic-batch-3')
     or n like '%basic forex course%' or n like '%batch 1%' or n like '%batch 2%' or n like '%batch 3%'
     or (n like '%free course%' and n not like '%fundamental%')
     or new.course_segment in ('batch1','batch2') then
    reg_at:=public.psp_user_registration_at_v205(new.user_id,coalesce(new.created_at,now()));
    new.course_segment:=case when reg_at < timestamptz '2026-09-01 00:00:00+08' then 'batch1' else 'batch2' end;
  end if;

  if tg_op='UPDATE' then
    new.course_key:=old.course_key;
  elsif new.course_segment='advance_fundamental' then
    new.course_key:='advance-fundamental';
  elsif new.course_segment='fundamental' then
    new.course_key:='fundamental';
  elsif new.course_segment='batch1' then
    new.course_key:='basic';
  elsif new.course_segment='batch2' then
    new.course_key:='basic-b2';
  elsif new.course_segment='advanced' then
    new.course_key:='advanced';
  end if;

  if new.course_segment='advance_fundamental' then
    new.course_name:='Advance Fundamental'; new.course_type:='paid';
    new.price:=case when coalesce(new.price,0)>0 then new.price else 150 end;
    new.currency:=coalesce(nullif(new.currency,''),'USD');
  elsif new.course_segment='advanced' then
    new.course_name:='Advanced Forex Course'; new.course_type:='paid';
    new.price:=case when coalesce(new.price,0)>0 then new.price else 150 end;
    new.currency:=coalesce(nullif(new.currency,''),'USD');
  elsif new.course_segment='fundamental' then
    new.course_name:='Fundamental Forex Course'; new.course_type:='free'; new.price:=0; new.currency:='USD';
  elsif new.course_segment='batch1' then
    new.course_name:='Basic Forex Course — Batch 1'; new.course_type:='free'; new.price:=0; new.currency:='USD';
  elsif new.course_segment='batch2' then
    new.course_name:='Basic Forex Course — Batch 2'; new.course_type:='free'; new.price:=0; new.currency:='USD';
  end if;
  -- Display the canonical free cohort from 14 Oct 2026 PKT without changing legacy keys/segments.
  if new.course_type='free'
     and (coalesce(new.created_at,now()) at time zone 'Asia/Karachi')::date >= date '2026-10-14' then
    if new.psp_batch_key='fundamental_b3' then
      new.course_name:='Fundamental Forex Course — Batch 3';
    elsif new.psp_batch_key='basic_b5' then
      new.course_name:='Basic Forex Course — Batch 5';
    elsif new.psp_batch_key='basic_b4' then
      new.course_name:='Basic Forex Course — Batch 4';
    elsif new.psp_batch_key='basic_b3' then
      new.course_name:='Basic Forex Course — Batch 3';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.psp_ad_complete_enrollment_v259(p_user_id uuid, p_full_name text, p_email text, p_whatsapp text, p_course_code text, p_utm_source text DEFAULT NULL::text, p_utm_medium text DEFAULT NULL::text, p_utm_campaign text DEFAULT NULL::text, p_utm_content text DEFAULT NULL::text, p_fbclid text DEFAULT NULL::text, p_ip_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_code text:=lower(trim(coalesce(p_course_code,'')));
  v_batch_key text;
  v_course_name text;
  v_enrollment_id uuid;
  v_client_id text;
  v_assignment record;
  v_submission_id uuid;
begin
  if v_code='technical' then
    v_batch_key:='basic_b5';
    v_course_name:='Basic Forex Course — Batch 5';
  elsif v_code='fundamental' then
    v_batch_key:='fundamental_b3';
    v_course_name:='Fundamental Forex Course — Batch 3';
  else
    raise exception 'Invalid Ad Link course.';
  end if;

  -- Use the latest idempotent batch-aware enrollment RPC when present.
  if to_regprocedure('public.psp_ad_ensure_enrollment_v268(uuid,text,text,text,text)') is not null then
    v_enrollment_id:=public.psp_ad_ensure_enrollment_v268(
      p_user_id,p_full_name,p_email,p_whatsapp,v_code
    );
  elsif to_regprocedure('public.psp_ad_ensure_enrollment_v267(uuid,text,text,text,text)') is not null then
    v_enrollment_id:=public.psp_ad_ensure_enrollment_v267(
      p_user_id,p_full_name,p_email,p_whatsapp,v_code
    );
  else
    raise exception 'Current batch enrollment function is missing.';
  end if;

  select * into v_assignment
  from public.psp_assign_enrollment_lead_v245(v_enrollment_id)
  limit 1;

  v_client_id:=public.psp_ad_short_client_id_v269(p_user_id);

  insert into public.psp_ad_submissions_v259(
    user_id,enrollment_id,assignment_id,course_code,course_batch_key,course_name,
    full_name,email,whatsapp,client_id,
    team_member_id,team_member_name,team_member_whatsapp,
    utm_source,utm_medium,utm_campaign,utm_content,fbclid,ip_hash
  ) values (
    p_user_id,v_enrollment_id,v_assignment.assignment_id,v_code,v_batch_key,v_course_name,
    nullif(trim(p_full_name),''),lower(trim(p_email)),nullif(trim(p_whatsapp),''),v_client_id,
    v_assignment.team_member_id,v_assignment.team_member_name,v_assignment.whatsapp_number,
    nullif(trim(p_utm_source),''),nullif(trim(p_utm_medium),''),nullif(trim(p_utm_campaign),''),
    nullif(trim(p_utm_content),''),nullif(trim(p_fbclid),''),nullif(trim(p_ip_hash),'')
  ) returning id into v_submission_id;

  return jsonb_build_object(
    'ok',true,'submission_id',v_submission_id,'user_id',p_user_id,
    'enrollment_id',v_enrollment_id,'course_code',v_code,
    'course_batch_key',v_batch_key,'course_name',v_course_name,
    'client_id',v_client_id,
    'assignment_id',v_assignment.assignment_id,
    'team_member_id',v_assignment.team_member_id,
    'team_member_name',v_assignment.team_member_name,
    'team_member_whatsapp',v_assignment.whatsapp_number
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.psp_ad_ensure_enrollment_v268(p_user_id uuid, p_full_name text, p_email text, p_whatsapp text, p_course_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_code text:=lower(trim(coalesce(p_course_code,'')));
  v_course_key text;
  v_batch_key text;
  v_course_name text;
  v_enrollment_id uuid;
  v_full_name text;
  v_email text;
  v_whatsapp text;
begin
  if p_user_id is null then raise exception 'User ID is required.'; end if;

  if v_code='technical' then
    v_course_key:='basic-b2';
    v_batch_key:='basic_b5';
    v_course_name:='Basic Forex Course — Batch 5';
  elsif v_code='fundamental' then
    v_course_key:='fundamental';
    v_batch_key:='fundamental_b3';
    v_course_name:='Fundamental Forex Course — Batch 3';
  else
    raise exception 'Invalid Ad Link course.';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id::text||':'||v_code||':'||v_batch_key,0)
  );

  -- V478 security: for an existing account, never trust public ad-form values
  -- as profile identity/contact data. New accounts already have a server-created
  -- profile before this RPC is called, so the same canonical path works for both.
  select
    nullif(trim(p.full_name),''),
    nullif(lower(trim(p.email)),''),
    nullif(regexp_replace(coalesce(p.whatsapp,''),'[^0-9+]','','g'),'')
  into v_full_name,v_email,v_whatsapp
  from public.profiles p
  where p.id=p_user_id;

  v_full_name:=coalesce(v_full_name,nullif(trim(p_full_name),''));
  v_email:=coalesce(v_email,nullif(lower(trim(p_email)),''));
  v_whatsapp:=coalesce(
    v_whatsapp,
    nullif(regexp_replace(coalesce(p_whatsapp,''),'[^0-9+]','','g'),'')
  );

  perform set_config('request.jwt.claim.sub',p_user_id::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub',p_user_id::text,
      'role','authenticated',
      'email',coalesce(v_email,'')
    )::text,
    true
  );

  select e.id into v_enrollment_id
  from public.course_enrollments e
  where e.user_id=p_user_id
    and lower(trim(coalesce(e.psp_batch_key,'')))=v_batch_key
    and (
      (v_code='technical' and lower(trim(coalesce(e.course_key,'')))
        in ('basic','basic-b2','basic-b3','basic-batch-2'))
      or
      (v_code='fundamental' and lower(trim(coalesce(e.course_key,'')))
        in ('fundamental','fundamental-b2','fundamental-b1'))
    )
  order by
    case when lower(trim(coalesce(e.course_key,'')))=v_course_key then 0 else 1 end,
    e.created_at asc nulls last,
    e.id asc
  limit 1;

  if v_enrollment_id is null then
    insert into public.course_enrollments(
      user_id,course_key,course_name,course_type,price,currency,
      full_name,email,whatsapp,payment_status,enrollment_status,
      access_granted_at,psp_batch_key,created_at,updated_at
    ) values (
      p_user_id,v_course_key,v_course_name,'free',0,'USD',
      v_full_name,v_email,v_whatsapp,
      'not_required','enrolled',clock_timestamp(),v_batch_key,
      clock_timestamp(),clock_timestamp()
    )
    returning id into v_enrollment_id;
  end if;

  update public.course_enrollments e
     set course_name=v_course_name,
         full_name=coalesce(v_full_name,e.full_name),
         email=coalesce(v_email,e.email),
         whatsapp=coalesce(v_whatsapp,e.whatsapp),
         payment_status='not_required',
         enrollment_status='enrolled',
         access_granted_at=coalesce(e.access_granted_at,clock_timestamp()),
         psp_batch_key=v_batch_key,
         updated_at=clock_timestamp()
   where e.id=v_enrollment_id;

  return v_enrollment_id;
end;
$function$;

create unique index course_enrollments_basic_b5_one_active_per_user
on public.course_enrollments (user_id)
where psp_batch_key='basic_b5' and course_type='free' and enrollment_status='enrolled';

update public.course_enrollments e
set psp_batch_key='basic_b5',course_name='Basic Forex Course — Batch 5'
from psp_batch5_move_snapshot s where e.id=s.id;

update public.psp_lead_assignments a
set course_batch_key='basic_b5',course_name='Basic Forex Course — Batch 5'
from psp_batch5_assignment_snapshot s where a.id=s.id;

do $verify$
begin
  if exists(select 1 from psp_batch5_move_snapshot s
     left join public.course_enrollments e on e.id=s.id
     where e.id is null or e.psp_batch_key is distinct from 'basic_b5'
        or e.course_name is distinct from 'Basic Forex Course — Batch 5'
        or (to_jsonb(e)-'psp_batch_key'-'course_name'-'updated_at') is distinct from s.unchanged)
     or exists(select 1 from psp_batch5_assignment_snapshot s
     left join public.psp_lead_assignments a on a.id=s.id
     where a.id is null or a.course_batch_key is distinct from 'basic_b5'
        or (to_jsonb(a)-'course_batch_key'-'course_name') is distinct from s.unchanged)
  then raise exception 'Batch 5 update failed verification; rolling back'; end if;
end
$verify$;
