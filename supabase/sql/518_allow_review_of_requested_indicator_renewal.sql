-- Applied migration 20261201051305
CREATE OR REPLACE FUNCTION public.psp_admin_verify_indicator_access_v518(p_request_id uuid, p_verified_broker text, p_verified_account text, p_verified_deposit numeric, p_confirmed boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 req public.ea_indicator_requests%rowtype;
 minimum_deposit numeric := 0;
 broker_clean text := lower(trim(coalesce(p_verified_broker,'')));
 account_clean text := trim(coalesce(p_verified_account,''));
 valid_until timestamptz := now()+interval '30 days';
begin
 if auth.uid() is null or not coalesce(public.psp_eai_is_admin(),false) then
  raise exception 'Only authorized PipSePaisa admins can approve indicator accounts.';
 end if;
 if p_confirmed is distinct from true then
  raise exception 'Please review the supporting deposit proof before approving.';
 end if;
 select * into req from public.ea_indicator_requests where id=p_request_id for update;
 if not found then raise exception 'Indicator request not found.'; end if;
 if req.status not in ('pending','under_review','rejected','approved','license_preparing') and not (req.status in ('ready','downloaded') and exists (select 1 from public.ea_indicator_renewal_requests rr where rr.request_id=req.id and rr.user_id=req.user_id and rr.status='pending')) then
  raise exception 'This request has already been issued; use the renewal process.';
 end if;
 if broker_clean not in ('exness','dprime','xm')
    or account_clean !~ '^[0-9]{5,20}$'
    or broker_clean<>lower(trim(coalesce(req.broker,'')))
    or account_clean<>trim(coalesce(req.trading_account_id,'')) then
  raise exception 'Invalid or changed broker/account. Refresh the application.';
 end if;
 if p_verified_deposit is null or p_verified_deposit<0 or p_verified_deposit>100000000 then
  raise exception 'Verified deposit is invalid.';
 end if;
 select coalesce(nullif(p.requirements->>'min_deposit_usd','')::numeric,0)
 into minimum_deposit from public.ea_indicator_products p where p.id=req.product_id;
 if not found then raise exception 'Indicator product not found.'; end if;
 if p_verified_deposit<greatest(minimum_deposit,coalesce(req.deposit_amount,0)) then
  raise exception 'Deposit below the required minimum.';
 end if;
 if req.deposit_proof_path is null
  or req.deposit_proof_path not like (req.user_id::text||'/'||req.id::text||'/%')
  or not exists(select 1 from storage.objects o
   where o.bucket_id='ea-indicator-proofs' and o.name=req.deposit_proof_path) then
  raise exception 'Deposit proof for this request is missing or invalid.';
 end if;
 -- The approval belongs to this specific broker/account; another approved
 -- account for the same user is left unchanged, including its expiry.
 insert into public.psp_indicator_account_approvals_v518(
  user_id,broker,trading_account_id,available_deposit,approved_expires_at,
  proof_path,request_id,reviewed_by,reviewed_at)
 values(req.user_id,broker_clean,account_clean,p_verified_deposit,valid_until,
  req.deposit_proof_path,req.id,auth.uid(),now())
 on conflict(user_id,broker,trading_account_id) do update set
  available_deposit=excluded.available_deposit,
  approved_expires_at=excluded.approved_expires_at,
  proof_path=excluded.proof_path,
  request_id=excluded.request_id,
  reviewed_by=excluded.reviewed_by,
  reviewed_at=excluded.reviewed_at;
 return jsonb_build_object('success',true,'broker',broker_clean,
  'trading_account_id',account_clean,'days',30,
  'approved_expires_at',valid_until,'independent_account_approval',true);
end;
$function$
;
