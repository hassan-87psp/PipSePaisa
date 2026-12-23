# Actual production JWT format regression

Production log context confirmed `psp_assign_enrollment_lead_v245` rejected the service caller when its single legacy role setting was empty after the first hotfix. `auth.role()` already reads either JWT representation. No grants, ownership predicates, profile protection, RLS or existing rows changed by this migration. Production preflight and postflight passed with SQL role switched to service_role, authenticated and anon, JSON-only role claims, new and historical accounts, retries, cross-account access denial, existing profile protection and zero residual fixture users. No external email or WhatsApp was sent.

## Regression (rollback only)
```sql
begin;
set local statement_timeout='30s';
set local lock_timeout='3s';
do $test$
declare
  u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
  em text:='psp-regression-'||u::text||'@example.invalid';
  em2 text:='psp-regression-'||v::text||'@example.invalid';
  e1 uuid; e2 uuid; oldid uuid; oldrow jsonb; r jsonb; cid text; c2 text;
  blocked boolean:=false; anon_blocked boolean:=false; profile_blocked boolean:=false;
  a_count integer;
begin
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claim.role','',true);
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  insert into auth.users(id,email,role,aud,raw_user_meta_data,raw_app_meta_data,created_at,updated_at)
  values(u,em,'authenticated','authenticated','{"full_name":"New rollback test","whatsapp":"+15550009999"}','{}',now(),now()),
        (v,em2,'authenticated','authenticated','{"full_name":"Existing rollback test","whatsapp":"+15550009998"}','{}',timestamptz '2026-10-20 00:00:00+08',now());
  c2:=public.psp_ad_short_client_id_v269(v);
  insert into public.course_enrollments(user_id,course_key,course_name,course_type,price,currency,full_name,email,whatsapp,payment_status,enrollment_status,created_at)
  values(v,'basic','Basic Forex Course','free',0,'USD','Existing rollback test',em2,'+15550009998','not_required','enrolled',timestamptz '2026-10-20 00:00:00+08') returning id into oldid;
  select to_jsonb(e) into oldrow from public.course_enrollments e where id=oldid;
  execute 'set local role service_role';
  if auth.role() is distinct from 'service_role' or auth.uid() is not null or current_setting('request.jwt.claim.role',true)<>'' then raise exception 'Incorrect JWT fixture'; end if;
  r:=public.psp_ad_complete_enrollment_v259(u,'New rollback test',em,'+15550009999','technical');
  e1:=(r->>'enrollment_id')::uuid; cid:=r->>'client_id';
  if r->>'ok' <> 'true' or cid !~ '^PSP-[0-9]{4}$' or r->>'assignment_id' is null or r->>'course_batch_key'<>'basic_b5' then raise exception 'Fresh service-role enrollment failed'; end if;
  if auth.uid() is not null or auth.role() is distinct from 'service_role' or current_setting('request.jwt.claim.role',true)<>'' then raise exception 'JWT restoration failed';end if;
  r:=public.psp_ad_complete_enrollment_v259(v,'Forged name',em2,'+15550008888','technical');
  e2:=(r->>'enrollment_id')::uuid;
  if e2=oldid or r->>'client_id' is distinct from c2 or r->>'assignment_id' is null then raise exception 'Existing service enrollment failed';end if;
  if public.psp_ad_ensure_enrollment_v268(u,'New rollback test',em,'+15550009999','technical') is distinct from e1 then raise exception 'Retry duplicate';end if;
  select count(*) into a_count from public.psp_assign_enrollment_lead_v245(e1);
  if a_count<>1 then raise exception 'Separate lead assignment RPC failed'; end if;
  execute 'reset role';
  if (select to_jsonb(e) from public.course_enrollments e where id=oldid) is distinct from oldrow then raise exception 'Prior batch changed';end if;
  if (select count(*) from public.course_enrollments where user_id=u and psp_batch_key='basic_b5')<>1 then raise exception 'Duplicate persisted'; end if;
  if not exists(select 1 from public.profiles where id=v and client_id=c2 and full_name='Existing rollback test' and whatsapp='+15550009998') then raise exception 'Existing profile changed';end if;
  if has_function_privilege('anon','public.psp_assign_enrollment_lead_v245(uuid)','execute') or has_function_privilege('authenticated','public.psp_ad_ensure_enrollment_v268(uuid,text,text,text,text)','execute') then raise exception 'Unauthorized RPC grant';end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  select count(*) into a_count from public.psp_assign_enrollment_lead_v245(e1);
  if a_count<>1 then raise exception 'Owner assignment denied'; end if;
  begin
    perform public.psp_assign_enrollment_lead_v245(e2);
  exception when others then
    if sqlerrm='You can only assign your own enrollment.' then blocked:=true; else raise;end if;
  end;
  if not blocked then raise exception 'Cross-account assignment allowed';end if;
  begin
    update public.profiles set client_id='PSP-TEST-BLOCKED' where id=u;
  exception when others then
    if sqlerrm='Protected profile fields cannot be changed by this account.' or sqlstate='42501' then profile_blocked:=true;else raise;end if;
  end;
  if not profile_blocked then raise exception 'Protected field write not blocked';end if;
  execute 'reset role';
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  execute 'set local role anon';
  begin
    perform public.psp_assign_enrollment_lead_v245(e1);
  exception when insufficient_privilege then anon_blocked:=true;
  end;
  if not anon_blocked then raise exception 'Anonymous assignment allowed';end if;
  execute 'reset role';
end;
$test$;
rollback;
```

## Rollback (requires authorization; reintroduces the legacy claim bug)
```sql
CREATE OR REPLACE FUNCTION public.psp_assign_enrollment_lead_v245(p_enrollment_id uuid)
 RETURNS TABLE(assignment_id uuid, team_member_id text, team_member_name text, whatsapp_number text, enrollment_id uuid, client_name text, client_email text, client_whatsapp text, course_key text, course_name text, assigned_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_enrollment public.course_enrollments%rowtype;
  v_member_id text;
  v_member_name text;
  v_member_whatsapp text;
  v_assignment public.psp_lead_assignments%rowtype;
  v_override_id text;
  v_link record;
  v_event record;
  v_service boolean := coalesce(current_setting('request.jwt.claim.role', true),'') = 'service_role';
  v_specific_owner boolean := false;
  v_had_assignment boolean := false;
  v_new_round_robin boolean := false;
begin
  if auth.uid() is null and not v_service then
    raise exception 'Authentication required.';
  end if;

  select e.* into v_enrollment
  from public.course_enrollments e
  where e.id = p_enrollment_id
  for update;

  if not found then raise exception 'Enrollment not found.'; end if;

  if not v_service
     and v_enrollment.user_id is distinct from auth.uid()
     and not public.psp_is_admin() then
    raise exception 'You can only assign your own enrollment.';
  end if;

  select o.team_member_id into v_override_id
  from public.psp_client_manager_override_v281 o
  where o.user_id = v_enrollment.user_id
  limit 1;

  if nullif(trim(coalesce(v_override_id,'')), '') is not null then
    v_member_id := v_override_id;
    v_specific_owner := true;
  else
    v_override_id := public.psp_transfer_owner_v478(v_enrollment.user_id);
    if nullif(trim(coalesce(v_override_id,'')), '') is not null then
      v_member_id := v_override_id;
      v_specific_owner := true;
    else
      if not exists (
        select 1 from public.team_client_attribution_v206 a
        where a.user_id = v_enrollment.user_id
      ) then
        select
          tl.assigned_team_member_id::text as team_member_id,
          tl.id::text as link_id,
          tl.source,
          tl.campaign,
          tl.slug,
          e.created_at
        into v_event
        from public.tracked_link_events e
        join public.tracked_links tl on tl.id=e.link_id
        where nullif(e.metadata->>'enrollment_id','') = v_enrollment.id::text
          and e.event_type='enrollment'
          and nullif(trim(coalesce(tl.assigned_team_member_id::text,'')),'') is not null
          and coalesce(tl.is_active,true)=true
        order by e.created_at asc,e.id asc
        limit 1;

        if found then
          insert into public.team_client_attribution_v206(
            user_id,team_member_id,link_id,source,campaign,reference_code,attributed_at,updated_at
          ) values (
            v_enrollment.user_id,
            v_event.team_member_id,
            v_event.link_id,
            v_event.source,
            v_event.campaign,
            v_event.slug,
            v_event.created_at,
            clock_timestamp()
          )
          on conflict(user_id) do nothing;
        end if;
      end if;

      select * into v_link
      from public.psp_link_team_for_user_v281(v_enrollment.user_id)
      limit 1;

      if found then
        v_member_id := v_link.team_member_id;
        v_member_name := v_link.team_member_name;
        v_member_whatsapp := v_link.whatsapp_number;
        v_specific_owner := true;
      elsif public.psp_specific_link_owner_v477(v_enrollment.user_id) is not null then
        return;
      end if;
    end if;
  end if;

  select a.* into v_assignment
  from public.psp_lead_assignments a
  where a.enrollment_id = p_enrollment_id
  limit 1;
  v_had_assignment := found;

  if v_member_id is null and v_had_assignment then
    v_member_id := v_assignment.team_member_id;
  end if;

  if v_member_id is null then
    select
      t.id::text,
      coalesce(nullif(trim(t.display_name), ''), nullif(trim(t.username), ''), 'PipSePaisa Team'),
      regexp_replace(coalesce(t.whatsapp_number, ''), '[^0-9]', '', 'g')
    into v_member_id, v_member_name, v_member_whatsapp
    from public.team_members t
    where coalesce(t.is_active, true) = true
      and coalesce(t.lead_distribution_enabled, true) = true
      and length(regexp_replace(coalesce(t.whatsapp_number, ''), '[^0-9]', '', 'g')) >= 8
    order by t.lead_last_assigned_at asc nulls first, t.id::text asc
    for update of t skip locked
    limit 1;

    if v_member_id is null then return; end if;
    v_new_round_robin := true;
  end if;

  if v_member_name is null or v_member_whatsapp is null then
    select
      coalesce(nullif(trim(t.display_name), ''), nullif(trim(t.username), ''), 'PipSePaisa Team'),
      regexp_replace(coalesce(t.whatsapp_number, ''), '[^0-9]', '', 'g')
    into v_member_name, v_member_whatsapp
    from public.team_members t
    where t.id::text = v_member_id
      and (not v_specific_owner or coalesce(t.is_active,true)=true)
    limit 1;
  end if;

  if v_member_name is null or length(coalesce(v_member_whatsapp,'')) < 8 then
    return;
  end if;

  insert into public.psp_lead_assignments (
    enrollment_id,user_id,team_member_id,team_member_name,team_member_whatsapp,
    course_key,course_name,course_batch_key,client_name,client_email,client_whatsapp,assigned_at
  ) values (
    v_enrollment.id,
    v_enrollment.user_id,
    v_member_id,
    v_member_name,
    v_member_whatsapp,
    v_enrollment.course_key,
    v_enrollment.course_name,
    v_enrollment.psp_batch_key,
    coalesce(nullif(trim(v_enrollment.full_name), ''), split_part(coalesce(v_enrollment.email, ''), '@', 1), 'PipSePaisa Student'),
    coalesce(v_enrollment.email, ''),
    coalesce(v_enrollment.whatsapp, ''),
    clock_timestamp()
  )
  on conflict on constraint psp_lead_assignments_enrollment_id_key do update set
    user_id = excluded.user_id,
    team_member_id = excluded.team_member_id,
    team_member_name = excluded.team_member_name,
    team_member_whatsapp = excluded.team_member_whatsapp,
    course_key = excluded.course_key,
    course_name = excluded.course_name,
    course_batch_key = excluded.course_batch_key,
    client_name = excluded.client_name,
    client_email = excluded.client_email,
    client_whatsapp = excluded.client_whatsapp
  returning * into v_assignment;

  update public.psp_lead_assignments a
  set team_member_id=v_member_id,
      team_member_name=v_member_name,
      team_member_whatsapp=v_member_whatsapp
  where a.user_id=v_enrollment.user_id
    and a.team_member_id is distinct from v_member_id;

  insert into public.psp_client_owner_v273(
    client_key,user_id,client_id,full_name,email,whatsapp,
    team_member_id,source,assigned_at,updated_at
  )
  values(
    public.psp_client_key_v273(
      v_enrollment.user_id,
      v_enrollment.email,
      v_enrollment.whatsapp,
      (select p.client_id from public.profiles p where p.id=v_enrollment.user_id limit 1)
    ),
    v_enrollment.user_id,
    coalesce((select p.client_id from public.profiles p where p.id=v_enrollment.user_id limit 1),''),
    coalesce(nullif(trim(v_enrollment.full_name),''),split_part(coalesce(v_enrollment.email,''),'@',1),'Client'),
    lower(trim(coalesce(v_enrollment.email,''))),
    regexp_replace(coalesce(v_enrollment.whatsapp,''),'[^0-9+]','','g'),
    v_member_id,
    case when v_specific_owner then 'Specific Assignment' else 'Round Robin' end,
    coalesce(v_assignment.assigned_at,clock_timestamp()),
    clock_timestamp()
  )
  on conflict(client_key) do update set
    user_id=excluded.user_id,
    client_id=coalesce(nullif(excluded.client_id,''),public.psp_client_owner_v273.client_id),
    full_name=coalesce(nullif(excluded.full_name,''),public.psp_client_owner_v273.full_name),
    email=coalesce(nullif(excluded.email,''),public.psp_client_owner_v273.email),
    whatsapp=coalesce(nullif(excluded.whatsapp,''),public.psp_client_owner_v273.whatsapp),
    team_member_id=excluded.team_member_id,
    source=excluded.source,
    assigned_at=excluded.assigned_at,
    updated_at=clock_timestamp();

  if v_new_round_robin then
    update public.team_members
    set lead_last_assigned_at = v_assignment.assigned_at,
        lead_assignment_count = coalesce(lead_assignment_count, 0) + 1
    where id::text = v_member_id;
  end if;

  return query select
    v_assignment.id,
    v_assignment.team_member_id,
    v_assignment.team_member_name,
    v_assignment.team_member_whatsapp,
    v_assignment.enrollment_id,
    v_assignment.client_name,
    v_assignment.client_email,
    v_assignment.client_whatsapp,
    v_assignment.course_key,
    v_assignment.course_name,
    v_assignment.assigned_at;
end;
$function$
;
```
