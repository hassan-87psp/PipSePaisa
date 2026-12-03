CREATE FUNCTION public.psp_direct_signup_reserve_v6(p_email_hash text,p_ip_hash text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE since_at timestamptz:=now()-interval '10 minutes'; email_lock bigint; ip_lock bigint;
BEGIN
 IF p_email_hash IS NULL OR p_email_hash !~ '^[a-f0-9]{64}$' OR (p_ip_hash IS NOT NULL AND p_ip_hash !~ '^[a-f0-9]{64}$') THEN RAISE EXCEPTION 'Invalid rate-limit key'; END IF;
 email_lock:=pg_catalog.hashtextextended(p_email_hash,353);
 ip_lock:=CASE WHEN p_ip_hash IS NULL THEN email_lock ELSE pg_catalog.hashtextextended(p_ip_hash,353) END;
 PERFORM pg_catalog.pg_advisory_xact_lock(least(email_lock,ip_lock));
 IF email_lock<>ip_lock THEN PERFORM pg_catalog.pg_advisory_xact_lock(greatest(email_lock,ip_lock)); END IF;
 IF (SELECT count(*) FROM public.psp_direct_signup_rate_v353 WHERE ip_hash=p_email_hash AND created_at>=since_at)>=6 THEN RETURN 'email_limit'; END IF;
 IF p_ip_hash IS NOT NULL AND (SELECT count(*) FROM public.psp_direct_signup_rate_v353 WHERE ip_hash=p_ip_hash AND created_at>=since_at)>=25 THEN RETURN 'ip_limit'; END IF;
 INSERT INTO public.psp_direct_signup_rate_v353(ip_hash) VALUES (p_email_hash);
 IF p_ip_hash IS NOT NULL AND p_ip_hash<>p_email_hash THEN INSERT INTO public.psp_direct_signup_rate_v353(ip_hash) VALUES(p_ip_hash); END IF;
 RETURN 'ok';
END $fn$;
REVOKE ALL ON FUNCTION public.psp_direct_signup_reserve_v6(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.psp_direct_signup_reserve_v6(text,text) TO service_role;
