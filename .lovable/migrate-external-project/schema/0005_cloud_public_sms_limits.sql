ALTER TABLE public.cloud_verifications ADD COLUMN requester_hash text;
CREATE INDEX cloud_verifications_requester_created_idx ON public.cloud_verifications(requester_hash,created_at);
CREATE INDEX cloud_verifications_created_idx ON public.cloud_verifications(created_at);
CREATE OR REPLACE FUNCTION public.reserve_cloud_verification(p_id uuid,p_phone text,p_hash text,p_requester text) RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
PERFORM pg_advisory_xact_lock(91834652);
IF p_phone IS NULL OR p_hash IS NULL OR p_requester IS NULL OR p_phone !~ '^967(77|78|71|70|73)[0-9]{7}$' OR length(p_hash)<>64 OR length(p_requester)<>64 THEN RETURN 'invalid'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.monitored_systems WHERE customer_phone=p_phone) THEN RETURN 'unlinked'; END IF;
IF EXISTS(SELECT 1 FROM public.cloud_verifications WHERE phone=p_phone AND created_at>now()-interval '60 seconds') THEN RETURN 'cooldown'; END IF;
IF (SELECT count(*) FROM public.cloud_verifications WHERE phone=p_phone AND created_at>now()-interval '1 hour')>=3 OR (SELECT count(*) FROM public.cloud_verifications WHERE requester_hash=p_requester AND created_at>now()-interval '1 hour')>=5 OR (SELECT count(*) FROM public.cloud_verifications WHERE created_at>now()-interval '1 hour')>=30 OR (SELECT count(*) FROM public.cloud_verifications WHERE created_at>now()-interval '24 hours')>=60 THEN RETURN 'limited'; END IF;
UPDATE public.cloud_verifications SET consumed_at=now() WHERE phone=p_phone AND consumed_at IS NULL;
INSERT INTO public.cloud_verifications(id,phone,code_hash,expires_at,requester_hash) VALUES(p_id,p_phone,p_hash,now()+interval '5 minutes',p_requester);
RETURN 'reserved';
END $$;
REVOKE ALL ON FUNCTION public.reserve_cloud_verification(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cloud_verification(uuid,text,text,text) TO service_role;