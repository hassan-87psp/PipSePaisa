SET LOCAL lock_timeout = '2s';
CREATE OR REPLACE FUNCTION public.psp_backfill_fc2_attributed_v303()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_added integer:=0;
begin
  if not (
    (session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role'
    or public.psp_is_admin()
  ) then raise exception 'Admin access required'; end if;

  if to_regclass('public.psp_ad_submissions_v259') is not null then
    with src as (
      select to_jsonb(s) j from public.psp_ad_submissions_v259 s
    ), e as (
      select j,
        coalesce(nullif(j->>'client_id',''),nullif(j->>'id',''),
          md5(coalesce(j->>'email','')||'|'||coalesce(j->>'whatsapp','')||'|'||coalesce(j->>'created_at',''))) sid,
        case when coalesce(j->>'created_at','') ~ '^\d{4}-\d{2}-\d{2}'
             then (j->>'created_at')::timestamptz else now() end at
      from src
      where lower(coalesce(j->>'utm_source','')) in ('freecourse2','freecourse2_chat')
         or lower(coalesce(j->>'utm_content',''))='chat_to_form'
    )
    insert into public.psp_fc2_journeys_v303(
      click_id,visitor_id,session_id,source,target_path,clicked_at,form_opened_at,enrolled_at,client_id,is_historical,meta
    )
    select
      'historic-'||left(sid,120),
      null,null,'freecourse2_chat','/sajid-khan-ghori/',at,at,at,
      nullif(j->>'client_id',''),true,
      jsonb_build_object('backfilled_from','psp_ad_submissions_v259','email',j->>'email','name',coalesce(j->>'full_name',j->>'name'))
    from e
    on conflict(click_id) do nothing;
    get diagnostics v_added = row_count;
  end if;
  return v_added;
end $function$;
CREATE OR REPLACE FUNCTION public.psp_backfill_freecourse2_history_v302()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer := 0;
  v_added integer := 0;
begin
  if not (
    (session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role'
    or public.psp_is_admin()
  ) then
    raise exception 'Admin access required';
  end if;

  -- Historical completed form submissions which already contain any
  -- FreeCourse2 marker in their stored JSON.
  if to_regclass('public.psp_ad_submissions_v259') is not null then
    with src as (
      select to_jsonb(s) j from public.psp_ad_submissions_v259 s
    ), e as (
      select j,
             coalesce(nullif(j->>'client_id',''),nullif(j->>'id',''),
               md5(coalesce(j->>'email','')||'|'||coalesce(j->>'whatsapp','')||'|'||coalesce(j->>'created_at',''))) sid,
             case when coalesce(j->>'created_at','') ~ '^\d{4}-\d{2}-\d{2}'
                  then (j->>'created_at')::timestamptz else now() end at
      from src
      where lower(j::text) like '%freecourse2%'
    )
    insert into public.psp_freecourse2_events_v300
      (visitor_id,session_id,event_type,source_path,target_path,referrer,utm_source,utm_medium,utm_campaign,client_id,meta,created_at)
    select
      'legacy-submit-'||left(sid,80),null,'enrollment','/freecourse2/','/sajid-khan-ghori/',
      null,'freecourse2','historical','historical-freecourse2',
      nullif(j->>'client_id',''),
      jsonb_build_object('historical',true,'backfilled_from','psp_ad_submissions_v259','name',coalesce(j->>'full_name',j->>'name'),'email',j->>'email'),
      at
    from e
    where not exists (
      select 1 from public.psp_freecourse2_events_v300 f
      where f.event_type='enrollment'
        and (f.visitor_id='legacy-submit-'||left(e.sid,80)
          or (nullif(e.j->>'client_id','') is not null and f.client_id=e.j->>'client_id'))
    );
    get diagnostics v_added = row_count;
    v_count := v_count + v_added;
  end if;

  -- Historical Ad analytics events, if they already carried FreeCourse2.
  if to_regclass('public.psp_ad_events_v261') is not null then
    with src as (
      select to_jsonb(a) j from public.psp_ad_events_v261 a
    ), e as (
      select j,
        coalesce(nullif(j->>'id',''),md5(j::text)) sid,
        lower(coalesce(j->>'event_type',j->>'event',j->>'type','')) typ,
        case when coalesce(j->>'created_at','') ~ '^\d{4}-\d{2}-\d{2}'
             then (j->>'created_at')::timestamptz else now() end at
      from src
      where lower(j::text) like '%freecourse2%'
    ), mapped as (
      select j,sid,at,
        case
          when typ like '%form%open%' then 'form_open'
          when typ like '%click%' then 'form_click'
          when typ like '%submit%' or typ like '%enroll%' then 'enrollment'
          when typ like '%open%' or typ like '%view%' then 'page_open'
          else null
        end ev
      from e
    )
    insert into public.psp_freecourse2_events_v300
      (visitor_id,session_id,event_type,source_path,target_path,referrer,utm_source,utm_medium,utm_campaign,client_id,meta,created_at)
    select
      'legacy-event-'||left(sid,80),
      'legacy-event-'||left(sid,80),
      ev,'/freecourse2/',null,null,'freecourse2','historical','historical-freecourse2',
      nullif(j->>'client_id',''),
      jsonb_build_object('historical',true,'backfilled_from','psp_ad_events_v261'),
      at
    from mapped m
    where ev is not null
      and not exists (
        select 1 from public.psp_freecourse2_events_v300 f
        where f.visitor_id='legacy-event-'||left(m.sid,80) and f.event_type=m.ev
      );
    get diagnostics v_added = row_count;
    v_count := v_count + v_added;
  end if;

  return v_count;
end
$function$;
CREATE OR REPLACE FUNCTION public.psp_fc2_rebuild_cache_v307()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;j jsonb;blob text;em text;wa text;sd timestamptz;hit boolean;direct_n int:=0;event_n int:=0;chat_n int:=0;total_n int:=0;
begin
 if not((session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role' or public.psp_is_admin()) then raise exception 'Admin access required'; end if;
 truncate public.psp_fc2_enrollment_cache_v307; truncate public.psp_fc2_metric_cache_v307;

 for r in select to_jsonb(s) j from public.psp_ad_submissions_v259 s loop
   j:=r.j; blob:=lower(j::text);
   if blob like '%freecourse2_chat%' or (lower(coalesce(j->>'utm_source',j->>'source',''))='freecourse2' and lower(coalesce(j->>'utm_content',''))='chat_to_form') then
     perform public.psp_fc2_cache_submission_v307(j,'saved freecourse2_chat',false); direct_n:=direct_n+1; continue;
   end if;

   em:=lower(nullif(trim(j->>'email'),'')); wa:=nullif(regexp_replace(coalesce(j->>'whatsapp',j->>'whatsapp_number',''),'[^0-9]','','g'),'');
   sd:=case when coalesce(j->>'created_at','')~'^\d{4}-\d{2}-\d{2}' then (j->>'created_at')::timestamptz else now() end;
   hit:=false;

   if to_regclass('public.psp_ad_events_v261') is not null then
     select exists(
       select 1 from public.psp_ad_events_v261 e cross join lateral(select to_jsonb(e) x) q
       where (lower(q.x::text) like '%freecourse2_chat%' or (lower(coalesce(q.x->>'utm_source',q.x->>'source',''))='freecourse2' and lower(coalesce(q.x->>'utm_content',''))='chat_to_form'))
       and ((em is not null and lower(coalesce(q.x->>'email',''))=em) or (wa is not null and regexp_replace(coalesce(q.x->>'whatsapp',q.x->>'whatsapp_number',''),'[^0-9]','','g')=wa) or (nullif(j->>'client_id','') is not null and q.x->>'client_id'=j->>'client_id'))
     ) into hit;
     if hit then perform public.psp_fc2_cache_submission_v307(j,'matched old tracking event',true); event_n:=event_n+1; continue; end if;
   end if;

   if to_regclass('public.psp_live_chat_conversations') is not null then
     select exists(
       select 1 from public.psp_live_chat_conversations c cross join lateral(select to_jsonb(c) x) q
       where (lower(coalesce(q.x->>'source','')) in('freecourse2_chat','freecourse2') or lower(coalesce(q.x->>'first_page','')) like '%/freecourse2%' or lower(coalesce(q.x->>'current_page','')) like '%/freecourse2%' or lower(q.x::text) like '%freecourse2_chat%')
       and ((em is not null and lower(coalesce(q.x->>'visitor_email',q.x->>'email',''))=em) or (wa is not null and regexp_replace(coalesce(q.x->>'visitor_whatsapp',q.x->>'whatsapp',''),'[^0-9]','','g')=wa))
       and (coalesce(q.x->>'created_at','')!~'^\d{4}-\d{2}-\d{2}' or sd >= (q.x->>'created_at')::timestamptz-interval '10 minutes')
       and (coalesce(q.x->>'updated_at','')!~'^\d{4}-\d{2}-\d{2}' or sd <= (q.x->>'updated_at')::timestamptz+interval '24 hours')
     ) into hit;
     if hit then perform public.psp_fc2_cache_submission_v307(j,'matched old Live Desk chat',true); chat_n:=chat_n+1; end if;
   end if;
 end loop;

 if to_regclass('public.psp_ad_events_v261') is not null then
   insert into public.psp_fc2_metric_cache_v307(event_key,event_type,visitor_key,course_key,event_at,source_evidence)
   select 'legacy-'||md5(x::text),
     case when lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%form%open%' then 'form_open' else 'click' end,
     coalesce(nullif(x->>'visitor_id',''),nullif(x->>'session_id',''),md5(x::text)),
     case when lower(coalesce(x->>'course_key',x->>'course',x->>'course_name',''))~'(fund|ghulam|abbas)' then 'fundamental_b2' else 'technical_b3' end,
     case when coalesce(x->>'created_at','')~'^\d{4}-\d{2}-\d{2}' then (x->>'created_at')::timestamptz else now() end,
     'old tracking event'
   from (select to_jsonb(e) x from public.psp_ad_events_v261 e) z
   where (lower(x::text) like '%freecourse2_chat%' or (lower(coalesce(x->>'utm_source',x->>'source',''))='freecourse2' and lower(coalesce(x->>'utm_content',''))='chat_to_form'))
     and (lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%click%' or lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%form%open%')
   on conflict(event_key) do nothing;
 end if;

 if to_regclass('public.psp_fc2_journeys_v303') is not null then
   insert into public.psp_fc2_metric_cache_v307
   select 'jclick-'||click_id,'click',coalesce(visitor_id,click_id),coalesce(course_key,case when lower(coalesce(target_path,''))~'(ghulam|fundamental)' then 'fundamental_b2' else 'technical_b3' end),clicked_at,'exact journey',now()
   from public.psp_fc2_journeys_v303 where coalesce(source,'freecourse2_chat')='freecourse2_chat'
   on conflict(event_key) do nothing;
   insert into public.psp_fc2_metric_cache_v307
   select 'jform-'||click_id,'form_open',coalesce(visitor_id,click_id),coalesce(course_key,case when lower(coalesce(target_path,''))~'(ghulam|fundamental)' then 'fundamental_b2' else 'technical_b3' end),form_opened_at,'exact journey',now()
   from public.psp_fc2_journeys_v303 where coalesce(source,'freecourse2_chat')='freecourse2_chat' and form_opened_at is not null
   on conflict(event_key) do nothing;
 end if;

 select count(*) into total_n from public.psp_fc2_enrollment_cache_v307;
 return jsonb_build_object('direct_marker_records',direct_n,'event_recovered_records',event_n,'live_chat_recovered_records',chat_n,'total_enrollment_records',total_n);
end $function$;
CREATE OR REPLACE FUNCTION public.psp_fc2_recover_old_v308()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s record;j jsonb;blob text;em text;wa text;sid text;k text;d timestamptz;ck text;matched boolean;direct_n int:=0;event_n int:=0;chat_n int:=0;total_n int:=0;
begin
 if not((session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role' or public.psp_is_admin()) then raise exception 'Admin access required'; end if;

 for s in select to_jsonb(x) j from public.psp_ad_submissions_v259 x loop
   j:=s.j;blob:=lower(j::text);
   d:=case when coalesce(j->>'created_at','')~'^\d{4}-\d{2}-\d{2}' then (j->>'created_at')::timestamptz else now() end;
   ck:=case when lower(coalesce(j->>'course_key',j->>'course',j->>'course_name',''))~'(fund|ghulam|abbas)' then 'fundamental_b2' else 'technical_b3' end;
   sid:=nullif(trim(coalesce(j->>'id',j->>'submission_id',j->>'lead_id','')),'');
   k:=coalesce(sid,nullif(trim(j->>'client_id'),'')||'|'||ck,md5(j::text));
   em:=lower(nullif(trim(j->>'email'),''));wa:=nullif(regexp_replace(coalesce(j->>'whatsapp',j->>'whatsapp_number',''),'[^0-9]','','g'),'');
   matched:=false;

   if blob like '%freecourse2_chat%' or (lower(coalesce(j->>'utm_source',j->>'source',''))='freecourse2' and lower(coalesce(j->>'utm_content',''))='chat_to_form') then
     matched:=true;direct_n:=direct_n+1;
     insert into public.psp_fc2_enrollment_cache_v307(cache_key,submission_id,created_at,full_name,email,whatsapp,client_id,course_key,course_label,batch_label,team_member_name,source,source_evidence,recovered)
     values(k,sid,d,nullif(coalesce(j->>'full_name',j->>'name'),''),nullif(j->>'email',''),nullif(coalesce(j->>'whatsapp',j->>'whatsapp_number'),''),nullif(j->>'client_id',''),ck,
       case when ck='fundamental_b2' then 'Ghulam Abbas' else 'Sajid Khan Ghori' end,case when ck='fundamental_b2' then 'Batch 2' else 'Batch 3' end,
       nullif(coalesce(j->>'team_member_name',j->>'assigned_manager',j->>'manager_name'),''),'freecourse2_chat','saved freecourse2_chat',false)
     on conflict(cache_key) do update set full_name=coalesce(excluded.full_name,psp_fc2_enrollment_cache_v307.full_name),email=coalesce(excluded.email,psp_fc2_enrollment_cache_v307.email),
       whatsapp=coalesce(excluded.whatsapp,psp_fc2_enrollment_cache_v307.whatsapp),client_id=coalesce(excluded.client_id,psp_fc2_enrollment_cache_v307.client_id),
       team_member_name=coalesce(excluded.team_member_name,psp_fc2_enrollment_cache_v307.team_member_name),source_evidence=excluded.source_evidence,recovered=false,refreshed_at=now();
   end if;

   if not matched and to_regclass('public.psp_ad_events_v261') is not null then
     select exists(select 1 from public.psp_ad_events_v261 e cross join lateral(select to_jsonb(e) x) q
       where (lower(q.x::text) like '%freecourse2_chat%' or (lower(coalesce(q.x->>'utm_source',q.x->>'source',''))='freecourse2' and lower(coalesce(q.x->>'utm_content',''))='chat_to_form'))
       and ((em is not null and lower(coalesce(q.x->>'email',''))=em) or (wa is not null and regexp_replace(coalesce(q.x->>'whatsapp',q.x->>'whatsapp_number',''),'[^0-9]','','g')=wa) or (nullif(j->>'client_id','') is not null and q.x->>'client_id'=j->>'client_id'))) into matched;
     if matched then event_n:=event_n+1; end if;
   end if;

   if not matched and to_regclass('public.psp_live_chat_conversations') is not null then
     select exists(select 1 from public.psp_live_chat_conversations c cross join lateral(select to_jsonb(c) x) q
       where (lower(coalesce(q.x->>'source','')) in('freecourse2_chat','freecourse2') or lower(coalesce(q.x->>'first_page','')) like '%/freecourse2%' or lower(coalesce(q.x->>'current_page','')) like '%/freecourse2%' or lower(q.x::text) like '%freecourse2_chat%')
       and ((em is not null and lower(coalesce(q.x->>'visitor_email',q.x->>'email',''))=em) or (wa is not null and regexp_replace(coalesce(q.x->>'visitor_whatsapp',q.x->>'whatsapp',''),'[^0-9]','','g')=wa))
       and (coalesce(q.x->>'created_at','')!~'^\d{4}-\d{2}-\d{2}' or d>=(q.x->>'created_at')::timestamptz-interval '10 minutes')
       and (coalesce(q.x->>'updated_at','')!~'^\d{4}-\d{2}-\d{2}' or d<=(q.x->>'updated_at')::timestamptz+interval '24 hours')) into matched;
     if matched then chat_n:=chat_n+1; end if;
   end if;

   if matched and not (blob like '%freecourse2_chat%' or (lower(coalesce(j->>'utm_source',j->>'source',''))='freecourse2' and lower(coalesce(j->>'utm_content',''))='chat_to_form')) then
     insert into public.psp_fc2_enrollment_cache_v307(cache_key,submission_id,created_at,full_name,email,whatsapp,client_id,course_key,course_label,batch_label,team_member_name,source,source_evidence,recovered)
     values(k,sid,d,nullif(coalesce(j->>'full_name',j->>'name'),''),nullif(j->>'email',''),nullif(coalesce(j->>'whatsapp',j->>'whatsapp_number'),''),nullif(j->>'client_id',''),ck,
       case when ck='fundamental_b2' then 'Ghulam Abbas' else 'Sajid Khan Ghori' end,case when ck='fundamental_b2' then 'Batch 2' else 'Batch 3' end,
       nullif(coalesce(j->>'team_member_name',j->>'assigned_manager',j->>'manager_name'),''),'freecourse2_chat',
       case when chat_n>0 then 'matched Live Desk chat' else 'matched old tracking event' end,true)
     on conflict(cache_key) do update set full_name=coalesce(excluded.full_name,psp_fc2_enrollment_cache_v307.full_name),email=coalesce(excluded.email,psp_fc2_enrollment_cache_v307.email),
       whatsapp=coalesce(excluded.whatsapp,psp_fc2_enrollment_cache_v307.whatsapp),client_id=coalesce(excluded.client_id,psp_fc2_enrollment_cache_v307.client_id),
       team_member_name=coalesce(excluded.team_member_name,psp_fc2_enrollment_cache_v307.team_member_name),source_evidence=excluded.source_evidence,recovered=true,refreshed_at=now();
   end if;
 end loop;

 -- Historical click/form metrics.
 if to_regclass('public.psp_ad_events_v261') is not null then
   insert into public.psp_fc2_metric_cache_v307(event_key,event_type,visitor_key,course_key,event_at,source_evidence)
   select 'legacy-'||md5(x::text),case when lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%form%open%' then 'form_open' else 'click' end,
     coalesce(nullif(x->>'visitor_id',''),nullif(x->>'session_id',''),md5(x::text)),
     case when lower(coalesce(x->>'course_key',x->>'course',x->>'course_name',''))~'(fund|ghulam|abbas)' then 'fundamental_b2' else 'technical_b3' end,
     case when coalesce(x->>'created_at','')~'^\d{4}-\d{2}-\d{2}' then (x->>'created_at')::timestamptz else now() end,'historical tracking'
   from(select to_jsonb(e) x from public.psp_ad_events_v261 e) z
   where (lower(x::text) like '%freecourse2_chat%' or (lower(coalesce(x->>'utm_source',x->>'source',''))='freecourse2' and lower(coalesce(x->>'utm_content',''))='chat_to_form'))
     and (lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%click%' or lower(coalesce(x->>'event_type',x->>'event',x->>'type','')) like '%form%open%')
   on conflict(event_key) do nothing;
 end if;

 select count(*) into total_n from public.psp_fc2_enrollment_cache_v307;
 return jsonb_build_object('direct_marker_records',direct_n,'event_matches',event_n,'live_chat_matches',chat_n,'total_cached_enrollments',total_n);
end $function$;

-- Verify least-privilege behavior in the migration transaction.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','',true);
DO $guard_test$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['psp_backfill_fc2_attributed_v303','psp_backfill_freecourse2_history_v302','psp_fc2_rebuild_cache_v307','psp_fc2_recover_old_v308']
  LOOP
    BEGIN
      EXECUTE format('SELECT public.%I()',f);
      RAISE EXCEPTION 'Regression: unauthorized call succeeded';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Admin access required' THEN RAISE; END IF;
    END;
  END LOOP;
END
$guard_test$;
RESET ROLE;
