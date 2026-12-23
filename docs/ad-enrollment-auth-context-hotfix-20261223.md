# Ad enrollment auth-context hotfix — 2026-12-23

Production PostgreSQL error context identified `psp_ad_short_client_id_v269` (called from `psp_ad_complete_enrollment_v259`) updating `profiles.client_id` under the impersonated auth UID left by `psp_ad_ensure_enrollment_v268`. The approved single-function migration restores the three original claim settings before returning. No trigger, policy, grant or existing row was altered by the migration. The existing Batch 5 database routing remains unchanged.

Production preflight and post-deployment regression used synthetic fixtures in rollback transactions, with zero residual fixture auth users. No live email or WhatsApp message was sent.

## Regression SQL (run only in rollback transaction)
```sql
begin;
set local statement_timeout='25s';
set local lock_timeout='3s';
do $test$
declare
  u uuid := gen_random_uuid();
  em text := 'psp-regression-'||u::text||'@example.invalid';
  r jsonb;
  eid uuid;
  cid text;
  before_profile jsonb;
  blocked boolean:=false;
begin
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claim.role','service_role',true);
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  insert into auth.users(id,email,role,aud,raw_user_meta_data,raw_app_meta_data,created_at,updated_at)
  values(u,em,'authenticated','authenticated','{"full_name":"PSP rollback regression","whatsapp":"+15550009999"}','{}',now(),now());
  if not exists(select 1 from public.profiles where id=u and client_id ~ '^PSP-[0-9]{8}$') then raise exception 'Expected generated long client ID'; end if;
  r:=public.psp_ad_complete_enrollment_v259(u,'PSP rollback regression',em,'+15550009999','technical');
  eid:=(r->>'enrollment_id')::uuid;
  cid:=r->>'client_id';
  if r->>'ok'<>'true' or cid !~ '^PSP-[0-9]{4}$' or r->>'course_batch_key'<>'basic_b5' or r->>'assignment_id' is null then raise exception 'Fresh enrollment result invalid';end if;
  if auth.uid() is not null or auth.role() is distinct from 'service_role' then raise exception 'Identity leaked';end if;
  if not exists(select 1 from public.course_enrollments where id=eid and user_id=u and psp_batch_key='basic_b5' and enrollment_status='enrolled' and payment_status='not_required') then raise exception 'Fresh enrollment not saved';end if;
  select to_jsonb(p)-'updated_at' into before_profile from public.profiles p where id=u;
  if public.psp_ad_ensure_enrollment_v268(u,'Altered name','different@example.invalid','+15550008888','technical') is distinct from eid then raise exception 'Existing enrollment not reused';end if;
  if (select count(*) from public.course_enrollments where user_id=u and psp_batch_key='basic_b5')<>1 then raise exception 'Duplicate enrollment';end if;
  if (select to_jsonb(p)-'updated_at' from public.profiles p where id=u) is distinct from before_profile then raise exception 'Existing profile changed';end if;
  if has_function_privilege('authenticated','public.psp_ad_ensure_enrollment_v268(uuid,text,text,text,text)','EXECUTE') or has_function_privilege('anon','public.psp_ad_ensure_enrollment_v268(uuid,text,text,text,text)','EXECUTE') then raise exception 'RPC exposed';end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  begin
    update public.profiles set client_id='PSP-TEST-BLOCKED' where id=u;
  exception when others then
    if sqlerrm='Protected profile fields cannot be changed by this account.' then blocked:=true; else raise;end if;
  end;
  if not blocked then raise exception 'Profile protection failed';end if;
end;
$test$;
rollback;
```

## Rollback SQL (requires authorized deployment; reintroduces original bug)
```sql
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
$function$
;
```
