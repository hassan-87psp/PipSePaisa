SET LOCAL lock_timeout = '2s';
CREATE OR REPLACE FUNCTION public.psp_admin_fc2_enrollments_v305(p_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_course text DEFAULT 'all'::text, p_limit integer DEFAULT 5000)
 RETURNS TABLE(created_at timestamp with time zone, full_name text, email text, whatsapp text, client_id text, course_key text, course_label text, batch_label text, team_member_name text, utm_source text, utm_campaign text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- SQL Editor runs as postgres/supabase_admin and has no normal app JWT.
  -- Bypass psp_is_admin() there, but keep the normal admin check for the web Admin Panel.
  if not ((session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role') then
    if not public.psp_is_admin() then
      raise exception 'Admin access required';
    end if;
  end if;

  return query
  with
  -- Historical event rows that contain the exact Chat source anywhere.
  event_tagged as (
    select
      to_jsonb(e) as j,
      nullif(lower(trim(to_jsonb(e)->>'email')),'') as email_key,
      nullif(regexp_replace(coalesce(to_jsonb(e)->>'whatsapp',to_jsonb(e)->>'whatsapp_number',''),'[^0-9]','','g'),'') as wa_key,
      nullif(trim(coalesce(to_jsonb(e)->>'visitor_id',to_jsonb(e)->>'visitor','')),'') as visitor_key,
      nullif(trim(coalesce(to_jsonb(e)->>'client_id',to_jsonb(e)->>'client','')),'') as client_key,
      nullif(trim(coalesce(to_jsonb(e)->>'submission_id',to_jsonb(e)->>'lead_id','')),'') as submission_key
    from public.psp_ad_events_v261 e
    where lower(to_jsonb(e)::text) like '%freecourse2_chat%'
       or (
         lower(coalesce(to_jsonb(e)->>'utm_source',to_jsonb(e)->>'source',''))='freecourse2'
         and lower(coalesce(to_jsonb(e)->>'utm_content',''))='chat_to_form'
       )
  ),

  submission_src as (
    select
      to_jsonb(s) as j,
      s.created_at as raw_created_at,
      lower(to_jsonb(s)::text) as blob,
      nullif(lower(trim(to_jsonb(s)->>'email')),'') as email_key,
      nullif(regexp_replace(coalesce(to_jsonb(s)->>'whatsapp',to_jsonb(s)->>'whatsapp_number',''),'[^0-9]','','g'),'') as wa_key,
      nullif(trim(coalesce(to_jsonb(s)->>'visitor_id',to_jsonb(s)->>'visitor','')),'') as visitor_key,
      nullif(trim(coalesce(to_jsonb(s)->>'client_id',to_jsonb(s)->>'client','')),'') as client_key,
      nullif(trim(coalesce(to_jsonb(s)->>'id',to_jsonb(s)->>'submission_id','')),'') as submission_key
    from public.psp_ad_submissions_v259 s
  ),

  -- A submission is Chat-sourced if:
  -- 1) its own saved row contains the exact marker, OR
  -- 2) an old tracking-event row with that marker matches its visitor/client/contact identity.
  matched_submissions as (
    select s.*,
      case
        when s.blob like '%freecourse2_chat%' then false
        else true
      end as recovered_from_event
    from submission_src s
    where
      s.blob like '%freecourse2_chat%'
      or (
        s.blob like '%"utm_source": "freecourse2"%'
        and s.blob like '%chat_to_form%'
      )
      or exists (
        select 1
        from event_tagged e
        where
          (e.visitor_key is not null and s.visitor_key=e.visitor_key)
          or (e.client_key is not null and s.client_key=e.client_key)
          or (e.submission_key is not null and s.submission_key=e.submission_key)
          or (e.email_key is not null and s.email_key=e.email_key)
          or (e.wa_key is not null and s.wa_key=e.wa_key)
      )
  ),

  -- Current/latest manager assignment. This also fills old submission rows
  -- where team_member_name wasn't stored on the ad submission itself.
  enriched as (
    select
      m.*,
      la.team_member_name as assigned_from_lead,
      la.course_key as assigned_course_key,
      la.course_name as assigned_course_name
    from matched_submissions m
    left join lateral (
      select a.team_member_name,a.course_key,a.course_name
      from public.psp_lead_assignments a
      where
        (m.email_key is not null and lower(coalesce(a.client_email,''))=m.email_key)
        or (
          m.wa_key is not null
          and regexp_replace(coalesce(a.client_whatsapp,''),'[^0-9]','','g')=m.wa_key
        )
        or (
          nullif(trim(coalesce(m.j->>'user_id','')),'') is not null
          and a.user_id::text=trim(m.j->>'user_id')
        )
      order by a.assigned_at desc
      limit 1
    ) la on true
  ),

  normalized as (
    select
      coalesce(
        raw_created_at,
        case when coalesce(j->>'created_at','') ~ '^\d{4}-\d{2}-\d{2}' then (j->>'created_at')::timestamptz end,
        now()
      ) as at,
      coalesce(nullif(j->>'full_name',''),nullif(j->>'name','')) as nm,
      nullif(j->>'email','') as em,
      coalesce(nullif(j->>'whatsapp',''),nullif(j->>'whatsapp_number','')) as wa,
      nullif(j->>'client_id','') as cid,
      lower(coalesce(j->>'course_key',j->>'course',assigned_course_key,'')) as raw_course,
      lower(coalesce(j->>'course_name',assigned_course_name,'')) as raw_course_name,
      coalesce(
        nullif(j->>'team_member_name',''),
        nullif(j->>'assigned_manager',''),
        nullif(j->>'manager_name',''),
        nullif(assigned_from_lead,'')
      ) as manager,
      coalesce(
        nullif(j->>'utm_campaign',''),
        nullif(j->>'campaign','')
      ) as campaign,
      recovered_from_event,
      coalesce(client_key,email_key,wa_key,submission_key,md5(j::text)) as identity_key
    from enriched
  ),

  classified as (
    select *,
      case
        when raw_course like '%fund%'
          or raw_course_name like '%fund%'
          or raw_course_name like '%ghulam%'
          or raw_course_name like '%abbas%'
        then 'fundamental_b2'
        else 'technical_b3'
      end as norm_course
    from normalized
  ),

  deduped as (
    select distinct on (identity_key,norm_course) *
    from classified
    where identity_key is not null
    order by identity_key,norm_course,at desc
  )

  select
    d.at,
    d.nm,
    d.em,
    d.wa,
    d.cid,
    d.norm_course,
    case when d.norm_course='fundamental_b2' then 'Ghulam Abbas' else 'Sajid Khan Ghori' end,
    case when d.norm_course='fundamental_b2' then 'Batch 2' else 'Batch 3' end,
    nullif(d.manager,''),
    'freecourse2_chat'::text,
    nullif(d.campaign,'')
  from deduped d
  where (p_start is null or d.at >= p_start)
    and (p_end is null or d.at < p_end)
    and (coalesce(p_course,'all')='all' or d.norm_course=p_course)
  order by d.at desc
  limit greatest(1,least(coalesce(p_limit,5000),10000));
end
$function$;
CREATE OR REPLACE FUNCTION public.psp_admin_fc2_metrics_v305(p_start timestamp with time zone DEFAULT NULL::timestamp with time zone, p_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_course text DEFAULT 'all'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_clicks bigint := 0;
  v_forms bigint := 0;
  v_unique bigint := 0;
  v_hist bigint := 0;
begin
  -- SQL Editor runs as postgres/supabase_admin and has no normal app JWT.
  -- Bypass psp_is_admin() there, but keep the normal admin check for the web Admin Panel.
  if not ((session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role') then
    if not public.psp_is_admin() then
      raise exception 'Admin access required';
    end if;
  end if;

  with e as (
    select
      to_jsonb(a) j,
      lower(coalesce(to_jsonb(a)->>'event_type',to_jsonb(a)->>'event',to_jsonb(a)->>'type','')) ev,
      nullif(trim(coalesce(to_jsonb(a)->>'visitor_id',to_jsonb(a)->>'visitor','')),'') visitor_id,
      lower(coalesce(to_jsonb(a)->>'course_key',to_jsonb(a)->>'course',to_jsonb(a)->>'course_name','')) raw_course,
      case
        when coalesce(to_jsonb(a)->>'created_at','') ~ '^\d{4}-\d{2}-\d{2}'
        then (to_jsonb(a)->>'created_at')::timestamptz
        else now()
      end at
    from public.psp_ad_events_v261 a
    where lower(to_jsonb(a)::text) like '%freecourse2_chat%'
       or (
         lower(coalesce(to_jsonb(a)->>'utm_source',to_jsonb(a)->>'source',''))='freecourse2'
         and lower(coalesce(to_jsonb(a)->>'utm_content',''))='chat_to_form'
       )
  ), f as (
    select *,
      case when raw_course like '%fund%' or raw_course like '%ghulam%' or raw_course like '%abbas%'
           then 'fundamental_b2' else 'technical_b3' end norm_course
    from e
    where (p_start is null or at>=p_start)
      and (p_end is null or at<p_end)
  )
  select
    count(*) filter (where ev like '%click%'),
    count(*) filter (where ev like '%form%open%'),
    count(distinct visitor_id)
  into v_clicks,v_forms,v_unique
  from f
  where coalesce(p_course,'all')='all' or norm_course=p_course;

  -- Include exact V303/V304 journeys only if the historical event stream
  -- didn't already provide the same funnel count.
  if coalesce(v_clicks,0)=0 and to_regclass('public.psp_fc2_journeys_v303') is not null then
    select
      count(distinct coalesce(j.visitor_id,j.click_id)),
      count(distinct coalesce(j.visitor_id,j.click_id)) filter (where j.form_opened_at is not null),
      count(distinct j.visitor_id)
    into v_clicks,v_forms,v_unique
    from public.psp_fc2_journeys_v303 j
    where coalesce(j.source,'freecourse2_chat')='freecourse2_chat'
      and (p_start is null or j.clicked_at>=p_start)
      and (p_end is null or j.clicked_at<p_end)
      and (
        coalesce(p_course,'all')='all'
        or coalesce(
             j.course_key,
             case
               when lower(coalesce(j.target_path,'')) like '%ghulam%'
                 or lower(coalesce(j.target_path,'')) like '%fundamental%'
               then 'fundamental_b2'
               else 'technical_b3'
             end
           )=p_course
      );
  end if;

  -- How many successful records required old-event recovery rather than
  -- carrying the marker directly on the submission itself.
  with event_tagged as (
    select
      nullif(trim(coalesce(to_jsonb(e)->>'visitor_id',to_jsonb(e)->>'visitor','')),'') visitor_key,
      nullif(trim(coalesce(to_jsonb(e)->>'client_id',to_jsonb(e)->>'client','')),'') client_key,
      nullif(lower(trim(to_jsonb(e)->>'email')),'') email_key,
      nullif(regexp_replace(coalesce(to_jsonb(e)->>'whatsapp',to_jsonb(e)->>'whatsapp_number',''),'[^0-9]','','g'),'') wa_key
    from public.psp_ad_events_v261 e
    where lower(to_jsonb(e)::text) like '%freecourse2_chat%'
  ), s as (
    select
      to_jsonb(a) j,
      lower(to_jsonb(a)::text) blob,
      nullif(trim(coalesce(to_jsonb(a)->>'visitor_id',to_jsonb(a)->>'visitor','')),'') visitor_key,
      nullif(trim(coalesce(to_jsonb(a)->>'client_id',to_jsonb(a)->>'client','')),'') client_key,
      nullif(lower(trim(to_jsonb(a)->>'email')),'') email_key,
      nullif(regexp_replace(coalesce(to_jsonb(a)->>'whatsapp',to_jsonb(a)->>'whatsapp_number',''),'[^0-9]','','g'),'') wa_key
    from public.psp_ad_submissions_v259 a
  )
  select count(*) into v_hist
  from s
  where s.blob not like '%freecourse2_chat%'
    and exists (
      select 1 from event_tagged e
      where (e.visitor_key is not null and e.visitor_key=s.visitor_key)
         or (e.client_key is not null and e.client_key=s.client_key)
         or (e.email_key is not null and e.email_key=s.email_key)
         or (e.wa_key is not null and e.wa_key=s.wa_key)
    );

  return jsonb_build_object(
    'link_clicks',coalesce(v_clicks,0),
    'form_opens',coalesce(v_forms,0),
    'unique_visitors',coalesce(v_unique,0),
    'historical_matched',coalesce(v_hist,0)
  );
end
$function$;
CREATE OR REPLACE FUNCTION public.psp_admin_fc2_recovery_audit_v305()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sub bigint := 0;
  v_evt bigint := 0;
  v_total bigint := 0;
begin
  if not ((session_user in ('postgres','supabase_admin') and coalesce(current_setting('role',true),'none') in ('none','postgres','supabase_admin')) or coalesce(current_setting('role',true),'') = 'service_role') then
    if not public.psp_is_admin() then
      raise exception 'Admin access required';
    end if;
  end if;

  select count(*) into v_sub
  from public.psp_ad_submissions_v259 s
  where lower(to_jsonb(s)::text) like '%freecourse2_chat%';

  select count(*) into v_evt
  from public.psp_ad_events_v261 e
  where lower(to_jsonb(e)::text) like '%freecourse2_chat%';

  select count(*) into v_total
  from public.psp_admin_fc2_enrollments_v305(null,null,'all',10000);

  return jsonb_build_object(
    'submission_rows_with_marker',v_sub,
    'event_rows_with_marker',v_evt,
    'recovered_enrollment_rows',v_total
  );
end
$function$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub','',true);
DO $guard_test$
DECLARE cmd text;
BEGIN
  FOREACH cmd IN ARRAY ARRAY[
    'SELECT public.psp_admin_fc2_enrollments_v305(now(),now(),NULL::text,1)',
    'SELECT public.psp_admin_fc2_metrics_v305(now(),now(),NULL::text)',
    'SELECT public.psp_admin_fc2_recovery_audit_v305()']
  LOOP
    BEGIN
      EXECUTE cmd;
      RAISE EXCEPTION 'Regression: unauthorized call succeeded';
    EXCEPTION WHEN raise_exception THEN
      IF SQLERRM <> 'Admin access required' THEN RAISE; END IF;
    END;
  END LOOP;
END
$guard_test$;
RESET ROLE;
