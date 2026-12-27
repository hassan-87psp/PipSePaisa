SET LOCAL lock_timeout='2s';
CREATE OR REPLACE FUNCTION public.psp_team_daily_auto_core_v207(p_team_member_id text, p_report_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d date:=coalesce(p_report_date,(now() at time zone 'Asia/Kuala_Lumpur')::date);
  ws date:=date_trunc('week',coalesce(p_report_date,(now() at time zone 'Asia/Kuala_Lumpur')::date)::timestamp)::date;
  base jsonb:=public.psp_team_daily_auto_core_v206(p_team_member_id,p_report_date);
  b1 integer:=0; b2 integer:=0; b3 integer:=0; b4 integer:=0; b5 integer:=0;
  fund integer:=0; fund1 integer:=0; fund2 integer:=0; fund3 integer:=0;
  adv integer:=0; advfund integer:=0;
  broker_new integer:=0; ib_shift integer:=0;
  xl numeric:=0; dl numeric:=0; el numeric:=0;
begin
  with ok as (
    select
      ce.user_id,
      a.attributed_at,
      lower(coalesce(ce.psp_batch_key,'')) as batch_key,
      case
        when lower(coalesce(ce.course_segment,'')) in ('advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_key,'')) in ('advance-fundamental','advanced-fundamental','advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_name,'')) like '%advance%fundamental%'
          or lower(coalesce(ce.course_name,'')) like '%advanced%fundamental%'
          then 'advance_fundamental'
        when lower(coalesce(ce.course_segment,''))='fundamental'
          or lower(coalesce(ce.course_key,''))='fundamental'
          or lower(coalesce(ce.course_name,'')) like '%fundamental%'
          then 'fundamental'
        when lower(coalesce(ce.course_segment,''))='advanced'
          or lower(coalesce(ce.course_key,''))='advanced'
          or lower(coalesce(ce.course_name,'')) like '%advanced%'
          then 'advanced'
        when lower(coalesce(ce.course_segment,'')) in ('batch1','batch2','batch3')
          or lower(coalesce(ce.course_key,'')) like 'basic%'
          or lower(coalesce(ce.course_name,'')) like '%basic forex course%'
          or lower(coalesce(ce.course_name,'')) like '%free course%'
          then 'free'
        else 'other'
      end as family
    from public.course_enrollments ce
    left join public.team_client_attribution_v206 a on a.user_id=ce.user_id
    where (a.team_member_id=p_team_member_id or (a.user_id is null and lower(coalesce(ce.psp_batch_key,'')) in ('basic_b5','fundamental_b3') and exists (
        select 1 from public.psp_lead_assignments la
        where la.enrollment_id=ce.id and la.user_id=ce.user_id
          and la.team_member_id=p_team_member_id
          and la.assigned_at >= public.psp_course_paid_event_at_v371(ce.id)
          and la.assigned_at <= public.psp_course_paid_event_at_v371(ce.id) + interval '5 seconds'
          and not exists (
            select 1 from public.psp_client_transfer_log_v273 l
            join public.psp_client_owner_v273 o on o.client_key=l.client_key
            where o.user_id=ce.user_id
          )
      )))
      and (
        lower(coalesce(ce.enrollment_status,''))='enrolled'
        or lower(coalesce(ce.payment_status,'')) in ('approved','paid','success','successful','completed','accepted')
        or lower(coalesce(ce.provider_status,'')) in ('approved','paid','success','successful','completed','accepted')
      )
      and (coalesce(ce.access_granted_at,ce.reviewed_at,ce.updated_at,ce.created_at) at time zone 'Asia/Kuala_Lumpur')::date=d
  )
  select
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b1'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-01')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b2'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-01'
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b3'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(where family='free' and batch_key='basic_b4')::integer,
    count(distinct user_id) filter(where family='free' and batch_key='basic_b5')::integer,
    count(distinct user_id) filter(where family='fundamental')::integer,
    count(distinct user_id) filter(
      where family='fundamental' and (
        batch_key='fundamental_b1'
        or (batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='fundamental' and (
        batch_key='fundamental_b2'
        or (batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-16'
            and (attributed_at at time zone 'Asia/Karachi')::date < date '2026-10-14')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='fundamental' and (
        batch_key='fundamental_b3'
        or (batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
            and (attributed_at at time zone 'Asia/Karachi')::date >= date '2026-10-14')
      )
    )::integer,
    count(distinct user_id) filter(where family='advanced')::integer,
    count(distinct user_id) filter(where family='advance_fundamental')::integer
  into b1,b2,b3,b4,b5,fund,fund1,fund2,fund3,adv,advfund
  from ok;

  select
    count(distinct av.user_id) filter(where lower(coalesce(to_jsonb(av)->>'existing_account','false')) not in ('true','t','1','yes'))::integer,
    count(distinct av.user_id) filter(where lower(coalesce(to_jsonb(av)->>'existing_account','false')) in ('true','t','1','yes'))::integer
  into broker_new,ib_shift
  from public.account_verifications av
  join public.team_client_attribution_v206 a on a.user_id=av.user_id
  where a.team_member_id=p_team_member_id
    and lower(coalesce(to_jsonb(av)->>'status',to_jsonb(av)->>'submission_status','')) in ('approved','accepted','verified','completed')
    and (coalesce(
      nullif(to_jsonb(av)->>'approved_at','')::timestamptz,
      nullif(to_jsonb(av)->>'reviewed_at','')::timestamptz,
      nullif(to_jsonb(av)->>'updated_at','')::timestamptz,
      nullif(to_jsonb(av)->>'submitted_at','')::timestamptz,
      av.created_at
    ) at time zone 'Asia/Kuala_Lumpur')::date=d;

  select coalesce(w.xm_lots,0),coalesce(w.dprime_lots,0),coalesce(w.exness_lots,0)
  into xl,dl,el
  from public.team_broker_weekly_v207 w
  where w.team_member_id=p_team_member_id and w.week_start=ws
  limit 1;

  xl:=coalesce(xl,0); dl:=coalesce(dl,0); el:=coalesce(el,0);

  return base || jsonb_build_object(
    'batch1_enrollments',coalesce(b1,0),
    'batch2_enrollments',coalesce(b2,0),
    'batch3_enrollments',coalesce(b3,0),
    'batch4_enrollments',coalesce(b4,0),
    'batch5_enrollments',coalesce(b5,0),
    'fundamental_enrollments',coalesce(fund,0),
    'fundamental_b1_enrollments',coalesce(fund1,0),
    'fundamental_b2_enrollments',coalesce(fund2,0),
    'fundamental_b3_enrollments',coalesce(fund3,0),
    'advance_enrollments',coalesce(adv,0),
    'advance_fundamental_enrollments',coalesce(advfund,0),
    'course_total',coalesce(b1,0)+coalesce(b2,0)+coalesce(b3,0)+coalesce(b4,0)+coalesce(b5,0)+coalesce(fund,0)+coalesce(adv,0)+coalesce(advfund,0),
    'broker_account_created',coalesce(broker_new,0),
    'ib_shift_completed',coalesce(ib_shift,0),
    'week_start',ws,
    'weekly_xm_lots',xl,
    'weekly_dprime_lots',dl,
    'weekly_exness_lots',el,
    'weekly_total_lots',xl+dl+el,
    'xm_lots',xl,
    'dprime_lots',dl,
    'exness_lots',el,
    'total_lots',xl+dl+el
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.psp_team_performance_range_v359(p_session_token text, p_start_date date, p_end_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_team text:=public.psp_team_member_from_session_v206(p_session_token);
  sd date:=coalesce(p_start_date,(now() at time zone 'Asia/Kuala_Lumpur')::date);
  ed date:=coalesce(p_end_date,coalesce(p_start_date,(now() at time zone 'Asia/Kuala_Lumpur')::date));
  sts timestamptz;
  ets timestamptz;
  base jsonb;
  b1 integer:=0;b2 integer:=0;b3 integer:=0;b4 integer:=0;b5 integer:=0;
  f1 integer:=0;f2 integer:=0;f3 integer:=0;fund integer:=0;
  adv integer:=0;advfund integer:=0;
begin
  if v_team is null then raise exception 'Invalid or expired Team Panel session.'; end if;
  if ed<sd then raise exception 'End date cannot be before start date.'; end if;
  if ed-sd>370 then raise exception 'Custom range cannot exceed 371 days.'; end if;

  base:=public.psp_team_performance_range_v207(p_session_token,sd,ed);
  sts:=sd::timestamp at time zone 'Asia/Kuala_Lumpur';
  ets:=(ed+1)::timestamp at time zone 'Asia/Kuala_Lumpur';

  with ok as (
    select
      ce.user_id,
      a.attributed_at,
      lower(coalesce(ce.psp_batch_key,'')) as batch_key,
      case
        when lower(coalesce(ce.course_segment,'')) in ('advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_key,'')) in ('advance-fundamental','advanced-fundamental','advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_name,'')) like '%advance%fundamental%'
          or lower(coalesce(ce.course_name,'')) like '%advanced%fundamental%'
          then 'advance_fundamental'
        when lower(coalesce(ce.course_segment,''))='fundamental'
          or lower(coalesce(ce.course_key,''))='fundamental'
          or lower(coalesce(ce.course_name,'')) like '%fundamental%'
          then 'fundamental'
        when lower(coalesce(ce.course_segment,''))='advanced'
          or lower(coalesce(ce.course_key,''))='advanced'
          or lower(coalesce(ce.course_name,'')) like '%advanced%'
          then 'advanced'
        when lower(coalesce(ce.course_segment,'')) in ('batch1','batch2','batch3')
          or lower(coalesce(ce.course_key,'')) like 'basic%'
          or lower(coalesce(ce.course_name,'')) like '%basic forex course%'
          or lower(coalesce(ce.course_name,'')) like '%free course%'
          then 'free'
        else 'other'
      end as family
    from public.course_enrollments ce
    left join public.team_client_attribution_v206 a on a.user_id=ce.user_id
    where (public.psp_team_member_at_event_v371(ce.user_id,public.psp_course_paid_event_at_v371(ce.id))=v_team or (public.psp_team_member_at_event_v371(ce.user_id,public.psp_course_paid_event_at_v371(ce.id)) is null and lower(coalesce(ce.psp_batch_key,'')) in ('basic_b5','fundamental_b3') and exists (
        select 1 from public.psp_lead_assignments la
        where la.enrollment_id=ce.id and la.user_id=ce.user_id
          and la.team_member_id=v_team
          and la.assigned_at >= public.psp_course_paid_event_at_v371(ce.id)
          and la.assigned_at <= public.psp_course_paid_event_at_v371(ce.id) + interval '5 seconds'
          and not exists (
            select 1 from public.psp_client_transfer_log_v273 l
            join public.psp_client_owner_v273 o on o.client_key=l.client_key
            where o.user_id=ce.user_id
          )
      )))
      and (
        lower(coalesce(ce.enrollment_status,''))='enrolled'
        or lower(coalesce(ce.payment_status,'')) in ('approved','paid','success','successful','completed','accepted')
        or lower(coalesce(ce.provider_status,'')) in ('approved','paid','success','successful','completed','accepted')
      )
      and public.psp_course_paid_event_at_v371(ce.id)>=sts
      and public.psp_course_paid_event_at_v371(ce.id)<ets
  )
  select
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b1'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date<date '2026-09-01')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b2'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date>=date '2026-09-01'
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date<date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='free' and (
        batch_key='basic_b3'
        or (batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date>=date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(where family='free' and batch_key='basic_b4')::integer,
    count(distinct user_id) filter(where family='free' and batch_key='basic_b5')::integer,
    count(distinct user_id) filter(where family='fundamental')::integer,
    count(distinct user_id) filter(
      where family='fundamental' and (
        batch_key='fundamental_b1'
        or (batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date<date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(
      where family='fundamental' and (
        batch_key='fundamental_b2'
        or (batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
            and (attributed_at at time zone 'Asia/Kuala_Lumpur')::date>=date '2026-09-16')
      )
    )::integer,
    count(distinct user_id) filter(where family='fundamental' and batch_key='fundamental_b3')::integer,
    count(distinct user_id) filter(where family='advanced')::integer,
    count(distinct user_id) filter(where family='advance_fundamental')::integer
  into b1,b2,b3,b4,b5,fund,f1,f2,f3,adv,advfund
  from ok;

  return base || jsonb_build_object(
    'batch1_users',coalesce(b1,0),
    'batch2_users',coalesce(b2,0),
    'batch3_users',coalesce(b3,0),
    'batch4_users',coalesce(b4,0),
    'batch5_users',coalesce(b5,0),
    'fundamental_users',coalesce(fund,0),
    'fundamental_b1_users',coalesce(f1,0),
    'fundamental_b2_users',coalesce(f2,0),
    'fundamental_b3_users',coalesce(f3,0),
    'advance_users',coalesce(adv,0),
    'advance_fundamental_users',coalesce(advfund,0),
    'course_total',
      coalesce(b1,0)+coalesce(b2,0)+coalesce(b3,0)+coalesce(b4,0)+coalesce(b5,0)+
      coalesce(fund,0)+coalesce(adv,0)+coalesce(advfund,0)
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.psp_team_daily_history_v355(p_session_token text, p_month integer DEFAULT NULL::integer, p_year integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_team text := public.psp_team_member_from_session_v206(p_session_token);
  v_now date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_month integer := coalesce(p_month,extract(month from v_now)::integer);
  v_year integer := coalesce(p_year,extract(year from v_now)::integer);
  v_start date;
  v_end date;
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_result jsonb;
begin
  if v_team is null then
    raise exception 'Invalid or expired Team Panel session.';
  end if;
  if v_month<1 or v_month>12 or v_year<2020 or v_year>2100 then
    raise exception 'Invalid month/year.';
  end if;

  v_start := make_date(v_year,v_month,1);
  v_end := (v_start + interval '1 month')::date;
  v_start_ts := v_start::timestamp at time zone 'Asia/Kuala_Lumpur';
  v_end_ts := v_end::timestamp at time zone 'Asia/Kuala_Lumpur';

  with
  manual as (
    select r.*
    from public.team_daily_activity_v206 r
    where r.team_member_id=v_team
      and r.report_date>=v_start
      and r.report_date<v_end
  ),
  regs as (
    select
      (a.attributed_at at time zone 'Asia/Kuala_Lumpur')::date as d,
      count(distinct a.user_id)::integer as registrations
    from public.team_client_attribution_v206 a
    where a.team_member_id=v_team
      and a.attributed_at>=v_start_ts
      and a.attributed_at<v_end_ts
    group by 1
  ),
  course_raw as (
    select
      ce.user_id,
      (coalesce(ce.access_granted_at,ce.reviewed_at,ce.updated_at,ce.created_at) at time zone 'Asia/Kuala_Lumpur')::date as d,
      a.attributed_at,
      lower(coalesce(ce.psp_batch_key,'')) as batch_key,
      case
        when lower(coalesce(ce.course_segment,'')) in ('advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_key,'')) in ('advance-fundamental','advanced-fundamental','advance_fundamental','advanced_fundamental')
          or lower(coalesce(ce.course_name,'')) like '%advance%fundamental%'
          or lower(coalesce(ce.course_name,'')) like '%advanced%fundamental%'
          then 'advance_fundamental'
        when lower(coalesce(ce.course_segment,''))='fundamental'
          or lower(coalesce(ce.course_key,''))='fundamental'
          or lower(coalesce(ce.course_name,'')) like '%fundamental%'
          then 'fundamental'
        when lower(coalesce(ce.course_segment,''))='advanced'
          or lower(coalesce(ce.course_key,''))='advanced'
          or lower(coalesce(ce.course_name,'')) like '%advanced%'
          then 'advanced'
        when lower(coalesce(ce.course_segment,'')) in ('batch1','batch2','batch3')
          or lower(coalesce(ce.course_key,'')) like 'basic%'
          or lower(coalesce(ce.course_name,'')) like '%basic forex course%'
          or lower(coalesce(ce.course_name,'')) like '%free course%'
          then 'free'
        else 'other'
      end as family
    from public.course_enrollments ce
    left join public.team_client_attribution_v206 a on a.user_id=ce.user_id
    where (a.team_member_id=v_team or (a.user_id is null and lower(coalesce(ce.psp_batch_key,'')) in ('basic_b5','fundamental_b3') and exists (
        select 1 from public.psp_lead_assignments la
        where la.enrollment_id=ce.id and la.user_id=ce.user_id
          and la.team_member_id=v_team
          and la.assigned_at >= public.psp_course_paid_event_at_v371(ce.id)
          and la.assigned_at <= public.psp_course_paid_event_at_v371(ce.id) + interval '5 seconds'
          and not exists (
            select 1 from public.psp_client_transfer_log_v273 l
            join public.psp_client_owner_v273 o on o.client_key=l.client_key
            where o.user_id=ce.user_id
          )
      )))
      and (
        lower(coalesce(ce.enrollment_status,''))='enrolled'
        or lower(coalesce(ce.payment_status,'')) in ('approved','paid','success','successful','completed','accepted')
        or lower(coalesce(ce.provider_status,'')) in ('approved','paid','success','successful','completed','accepted')
      )
      and coalesce(ce.access_granted_at,ce.reviewed_at,ce.updated_at,ce.created_at)>=v_start_ts
      and coalesce(ce.access_granted_at,ce.reviewed_at,ce.updated_at,ce.created_at)<v_end_ts
  ),
  courses as (
    select
      cr.d,
      count(distinct cr.user_id) filter(
        where cr.family='free' and (
          cr.batch_key='basic_b1'
          or (cr.batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-01')
        )
      )::integer as b1,
      count(distinct cr.user_id) filter(
        where cr.family='free' and (
          cr.batch_key='basic_b2'
          or (cr.batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-01'
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-16')
        )
      )::integer as b2,
      count(distinct cr.user_id) filter(
        where cr.family='free' and (
          cr.batch_key='basic_b3'
          or (cr.batch_key not in ('basic_b1','basic_b2','basic_b3','basic_b4','basic_b5')
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-16')
        )
      )::integer as b3,
      count(distinct cr.user_id) filter(where cr.family='free' and cr.batch_key='basic_b4')::integer as b4,
      count(distinct cr.user_id) filter(where cr.family='free' and cr.batch_key='basic_b5')::integer as b5,
      count(distinct cr.user_id) filter(where cr.family='fundamental')::integer as fund,
      count(distinct cr.user_id) filter(
        where cr.family='fundamental' and (
          cr.batch_key='fundamental_b1'
          or (cr.batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date < date '2026-09-16')
        )
      )::integer as fund1,
      count(distinct cr.user_id) filter(
        where cr.family='fundamental' and (
          cr.batch_key='fundamental_b2'
          or (cr.batch_key not in ('fundamental_b1','fundamental_b2','fundamental_b3')
              and (cr.attributed_at at time zone 'Asia/Kuala_Lumpur')::date >= date '2026-09-16')
        )
      )::integer as fund2,
      count(distinct cr.user_id) filter(where cr.family='fundamental' and cr.batch_key='fundamental_b3')::integer as fund3,
      count(distinct cr.user_id) filter(where cr.family='advanced')::integer as adv,
      count(distinct cr.user_id) filter(where cr.family='advance_fundamental')::integer as advfund
    from course_raw cr
    group by cr.d
  ),
  vip as (
    select
      (coalesce(pr.reviewed_at,pr.updated_at,pr.created_at) at time zone 'Asia/Kuala_Lumpur')::date as d,
      count(distinct pr.user_id)::integer as vip_joined
    from public.payment_requests pr
    join public.team_client_attribution_v206 a on a.user_id=pr.user_id
    where a.team_member_id=v_team
      and lower(coalesce(pr.status,'')) in ('approved','paid','success','successful','completed','accepted','confirmed','verified')
      and (
        lower(coalesce(to_jsonb(pr)->>'plan_name','')) like '%vip%'
        or lower(coalesce(pr.request_type,'')) like '%vip%'
        or coalesce(pr.amount,0)=50
      )
      and coalesce(pr.reviewed_at,pr.updated_at,pr.created_at)>=v_start_ts
      and coalesce(pr.reviewed_at,pr.updated_at,pr.created_at)<v_end_ts
    group by 1
  ),
  broker as (
    select
      (coalesce(av.reviewed_at,av.updated_at,av.submitted_at,av.created_at) at time zone 'Asia/Kuala_Lumpur')::date as d,
      count(distinct av.user_id) filter(where not coalesce(av.existing_account,false))::integer as new_accounts,
      count(distinct av.user_id) filter(where coalesce(av.existing_account,false))::integer as ib_shifts,
      count(distinct av.user_id) filter(where lower(coalesce(av.broker,''))='xm')::integer as xm_clients,
      count(distinct av.user_id) filter(where lower(coalesce(av.broker,'')) in ('dprime','doo prime','dooprime'))::integer as dprime_clients,
      count(distinct av.user_id) filter(where lower(coalesce(av.broker,''))='exness')::integer as exness_clients
    from public.account_verifications av
    join public.team_client_attribution_v206 a on a.user_id=av.user_id
    where a.team_member_id=v_team
      and lower(coalesce(av.submission_status,'')) in ('approved','accepted','verified','completed')
      and coalesce(av.reviewed_at,av.updated_at,av.submitted_at,av.created_at)>=v_start_ts
      and coalesce(av.reviewed_at,av.updated_at,av.submitted_at,av.created_at)<v_end_ts
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'manual',to_jsonb(m),
        'auto',jsonb_build_object(
          'report_date',m.report_date,
          'registrations',coalesce(r.registrations,0),
          'vip_joined',coalesce(v.vip_joined,0),
          'broker_account_created',coalesce(b.new_accounts,0),
          'ib_shift_completed',coalesce(b.ib_shifts,0),
          'batch1_enrollments',coalesce(c.b1,0),
          'batch2_enrollments',coalesce(c.b2,0),
          'batch3_enrollments',coalesce(c.b3,0),
          'batch4_enrollments',coalesce(c.b4,0),
          'batch5_enrollments',coalesce(c.b5,0),
          'fundamental_enrollments',coalesce(c.fund,0),
          'fundamental_b1_enrollments',coalesce(c.fund1,0),
          'fundamental_b2_enrollments',coalesce(c.fund2,0),
          'fundamental_b3_enrollments',coalesce(c.fund3,0),
          'advance_enrollments',coalesce(c.adv,0),
          'advance_fundamental_enrollments',coalesce(c.advfund,0),
          'course_total',
            coalesce(c.b1,0)+coalesce(c.b2,0)+coalesce(c.b3,0)+coalesce(c.b4,0)+coalesce(c.b5,0)+
            coalesce(c.fund,0)+coalesce(c.adv,0)+coalesce(c.advfund,0),
          'xm_clients',coalesce(b.xm_clients,0),
          'dprime_clients',coalesce(b.dprime_clients,0),
          'exness_clients',coalesce(b.exness_clients,0),
          'weekly_xm_lots',coalesce(w.xm_lots,0),
          'weekly_dprime_lots',coalesce(w.dprime_lots,0),
          'weekly_exness_lots',coalesce(w.exness_lots,0),
          'weekly_total_lots',coalesce(w.xm_lots,0)+coalesce(w.dprime_lots,0)+coalesce(w.exness_lots,0),
          'xm_lots',coalesce(w.xm_lots,0),
          'dprime_lots',coalesce(w.dprime_lots,0),
          'exness_lots',coalesce(w.exness_lots,0),
          'total_lots',coalesce(w.xm_lots,0)+coalesce(w.dprime_lots,0)+coalesce(w.exness_lots,0)
        )
      )
      order by m.report_date desc
    ),
    '[]'::jsonb
  )
  into v_result
  from manual m
  left join regs r on r.d=m.report_date
  left join courses c on c.d=m.report_date
  left join vip v on v.d=m.report_date
  left join broker b on b.d=m.report_date
  left join public.team_broker_weekly_v207 w
    on w.team_member_id=v_team
   and w.week_start=date_trunc('week',m.report_date::timestamp)::date;

  return v_result;
end;
$function$
;
DO $regression$
DECLARE member text; d date; expected integer; got integer;
BEGIN
 SELECT a.team_member_id,(coalesce(e.access_granted_at,e.reviewed_at,e.updated_at,e.created_at) at time zone 'Asia/Kuala_Lumpur')::date
 INTO member,d
 FROM public.course_enrollments e join public.psp_lead_assignments a on a.enrollment_id=e.id
 WHERE e.psp_batch_key='basic_b5' and e.enrollment_status='enrolled' and e.created_at>now()-interval '7 days'
 GROUP BY 1,2 ORDER BY count(*) DESC LIMIT 1;
 IF member is not null THEN
  SELECT count(distinct e.user_id) INTO expected FROM public.course_enrollments e
  JOIN public.psp_lead_assignments a on a.enrollment_id=e.id
  WHERE a.team_member_id=member and e.psp_batch_key='basic_b5' and e.enrollment_status='enrolled'
  AND (coalesce(e.access_granted_at,e.reviewed_at,e.updated_at,e.created_at) at time zone 'Asia/Kuala_Lumpur')::date=d;
  SELECT (public.psp_team_daily_auto_core_v207(member,d)->>'batch5_enrollments')::integer INTO got;
  IF got IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Daily Batch5 mismatch: expected %, got %',expected,got; END IF;
 END IF;
END $regression$;