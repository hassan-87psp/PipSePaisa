SET LOCAL lock_timeout='2s';
UPDATE public.courses SET enrollment_open=false WHERE course_key='fundamental' AND enrollment_open IS DISTINCT FROM false;
CREATE OR REPLACE FUNCTION public.psp_prepare_course_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_role text := coalesce(nullif(auth.role(),''),current_setting('request.jwt.claim.role',true),'');
  v_service boolean := false;
  v_admin boolean := false;
  v_is_infinity boolean := false;
  v_price numeric;
  v_currency text;
  v_name text;
begin
  v_service := v_role='service_role';
  if v_uid is null and not v_service then raise exception 'Authentication required.'; end if;
  if v_uid is not null then v_admin := public.psp_is_admin(); end if;

  v_is_infinity := lower(trim(coalesce(new.payment_provider,'')))='infinity'
    or lower(trim(coalesce(new.payment_method,''))) in ('local bank transfer','local bank','infinity');

  if tg_op='INSERT' then
    if v_service then
      if new.user_id is null then raise exception 'User ID is required for service payment enrollment.'; end if;
    elsif not v_admin then new.user_id:=v_uid;
    elsif new.user_id is null then new.user_id:=v_uid;
    end if;

    new.course_key:=lower(replace(trim(coalesce(new.course_key,'')),'_','-'));
    if new.course_key='advanced-fundamental' then new.course_key:='advance-fundamental'; end if;

    -- Free Fundamental enrollment is controlled by the catalog's enrollment_open flag.
    if (new.course_segment='fundamental' or new.course_key in ('fundamental','fundamental-course','fundamental-b1','fundamental-b2','fundamental-b3'))
       and not exists(select 1 from public.courses c where c.course_key='fundamental' and c.enrollment_open is true) then
      raise exception 'Fundamental course enrollment is currently closed.' using errcode='P0001';
    end if;

    if new.course_key in ('basic','basic-b2','fundamental') then
      new.course_type:='free'; new.price:=0; new.currency:='USD';
      new.payment_status:='not_required'; new.enrollment_status:='enrolled';
      new.access_granted_at:=coalesce(new.access_granted_at,now());
      new.reviewed_by:=null; new.reviewed_at:=null; new.rejection_reason:=null;
    elsif new.course_key in ('advanced','advance-fundamental','vsa') then
      select c.price,coalesce(nullif(trim(c.currency),''),'USD'),c.title
        into v_price,v_currency,v_name
      from public.courses c
      where lower(replace(trim(coalesce(c.course_key,'')),'_','-'))=new.course_key
      order by c.display_order nulls last,c.id limit 1;

      if new.course_key='vsa' and (v_price is null or v_price<=0) then raise exception 'VSA course is unavailable or has no valid price.'; end if;
      new.course_name:=coalesce(nullif(v_name,''),case when new.course_key='vsa' then 'VSA — Volume Spread Analysis' when new.course_key='advance-fundamental' then 'Advance Fundamental' else 'Advanced Forex Course' end);
      new.course_type:='paid';
      new.price:=coalesce(nullif(v_price,0),nullif(new.price,0),150);
      new.currency:=coalesce(nullif(v_currency,''),nullif(trim(coalesce(new.currency,'')),''),'USD');
      new.payment_status:='pending'; new.enrollment_status:='pending'; new.access_granted_at:=null;
      new.reviewed_by:=null; new.reviewed_at:=null; new.rejection_reason:=null;
      if nullif(trim(coalesce(new.payment_method,'')),'') is null then raise exception 'Payment method is required for the paid course.'; end if;
      if not v_is_infinity then
        if nullif(trim(coalesce(new.transaction_id,'')),'') is null then raise exception 'Transaction ID is required for the paid course.'; end if;
        if nullif(trim(coalesce(new.receipt_url,'')),'') is null then raise exception 'Payment receipt is required for the paid course.'; end if;
      end if;
    else
      raise exception 'Invalid course key.';
    end if;
    new.created_at:=coalesce(new.created_at,now());
  else
    new.user_id:=old.user_id; new.course_key:=old.course_key; new.created_at:=old.created_at;
    if v_service or v_admin then
      new.course_name:=coalesce(nullif(trim(coalesce(new.course_name,'')),''),old.course_name);
      new.course_type:=case when lower(coalesce(new.course_type,'')) in ('free','paid') then lower(new.course_type) else old.course_type end;
      new.price:=case when new.price is not null and new.price>=0 then new.price else old.price end;
      new.currency:=coalesce(nullif(trim(coalesce(new.currency,'')),''),old.currency);
      new.payment_status:=case when lower(coalesce(new.payment_status,'')) in ('not_required','pending','approved','rejected') then lower(new.payment_status) else old.payment_status end;
      new.enrollment_status:=case when lower(coalesce(new.enrollment_status,'')) in ('pending','enrolled','rejected','cancelled') then lower(new.enrollment_status) else old.enrollment_status end;
      if new.enrollment_status='enrolled' then new.access_granted_at:=coalesce(new.access_granted_at,now());
      elsif new.enrollment_status in ('pending','rejected','cancelled') then new.access_granted_at:=null; end if;
      if v_admin and (new.payment_status in ('approved','rejected') or new.enrollment_status in ('enrolled','rejected')) then
        new.reviewed_by:=v_uid; new.reviewed_at:=now();
      end if;
    else
      if old.user_id<>v_uid then raise exception 'You cannot update this enrollment.'; end if;
      new.course_name:=old.course_name; new.course_type:=old.course_type; new.price:=old.price; new.currency:=old.currency;
      new.payment_status:=old.payment_status; new.enrollment_status:=old.enrollment_status; new.access_granted_at:=old.access_granted_at;
      new.reviewed_by:=old.reviewed_by; new.reviewed_at:=old.reviewed_at; new.rejection_reason:=old.rejection_reason;
    end if;
  end if;

  new.full_name:=nullif(trim(coalesce(new.full_name,'')),'');
  new.email:=lower(nullif(trim(coalesce(new.email,'')),''));
  new.whatsapp:=nullif(trim(coalesce(new.whatsapp,'')),'');
  new.experience:=nullif(trim(coalesce(new.experience,'')),'');
  new.learning_goal:=nullif(trim(coalesce(new.learning_goal,'')),'');
  new.payment_method:=nullif(trim(coalesce(new.payment_method,'')),'');
  new.transaction_id:=nullif(trim(coalesce(new.transaction_id,'')),'');
  new.receipt_url:=nullif(trim(coalesce(new.receipt_url,'')),'');
  new.updated_at:=now();
  return new;
end;
$function$
;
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
  v_previous_sub text := current_setting('request.jwt.claim.sub', true);
  v_previous_role text := current_setting('request.jwt.claim.role', true);
  v_previous_claims text := current_setting('request.jwt.claims', true);
begin
  if p_user_id is null then raise exception 'User ID is required.'; end if;

  if v_code='technical' then
    v_course_key:='basic-b2';
    v_batch_key:='basic_b5';
    v_course_name:='Basic Forex Course — Batch 5';
  elsif v_code='fundamental' then
    if not exists(select 1 from public.courses c where c.course_key='fundamental' and c.enrollment_open is true) then
      raise exception 'Fundamental course enrollment is currently closed.' using errcode='P0001';
    end if;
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

  -- Restore the caller's original identity before subsequent service-only operations.
  perform set_config('request.jwt.claim.sub',coalesce(v_previous_sub,''),true);
  perform set_config('request.jwt.claim.role',coalesce(v_previous_role,''),true);
  perform set_config('request.jwt.claims',coalesce(v_previous_claims,''),true);

  return v_enrollment_id;
end;
$function$
;
DO $test$
DECLARE n integer;
BEGIN
 SELECT count(*) INTO n FROM public.courses WHERE course_key='fundamental' AND enrollment_open IS FALSE AND is_published IS TRUE;
 IF n<>1 THEN RAISE EXCEPTION 'Fundamental catalog close not verified'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.courses WHERE course_key='basic' AND enrollment_open IS TRUE) THEN RAISE EXCEPTION 'Technical course is not open'; END IF;
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 BEGIN
   INSERT INTO public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,full_name,email,whatsapp) VALUES(gen_random_uuid(),'fundamental','Fundamental Forex Course','free',0,'USD','Regression test','closure-test@example.invalid','0000000000');
   RAISE EXCEPTION 'Fundamental insert unexpectedly succeeded';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Fundamental course enrollment is currently closed.' THEN RAISE; END IF;
 END;
 BEGIN
   PERFORM public.psp_ad_ensure_enrollment_v268(gen_random_uuid(),'Regression test','closure-test@example.invalid','0000000000','fundamental');
   RAISE EXCEPTION 'Fundamental ad RPC unexpectedly succeeded';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM <> 'Fundamental course enrollment is currently closed.' THEN RAISE; END IF;
 END;
END $test$;