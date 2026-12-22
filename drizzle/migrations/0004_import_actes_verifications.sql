CREATE TABLE public.cloud_verifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),phone text NOT NULL,code_hash text NOT NULL,expires_at timestamptz NOT NULL,consumed_at timestamptz,attempts integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.cloud_verifications TO service_role;
ALTER TABLE public.cloud_verifications ENABLE ROW LEVEL SECURITY;
CREATE INDEX cloud_verifications_phone_created_idx ON public.cloud_verifications(phone,created_at DESC);
CREATE OR REPLACE FUNCTION public.consume_cloud_verification(p_id uuid,p_hash text) RETURNS text LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v public.cloud_verifications;
BEGIN
SELECT * INTO v FROM public.cloud_verifications WHERE id=p_id FOR UPDATE;
IF NOT FOUND OR v.consumed_at IS NOT NULL OR v.expires_at<=now() OR v.attempts>=5 THEN RETURN NULL; END IF;
UPDATE public.cloud_verifications SET attempts=attempts+1 WHERE id=p_id;
IF v.code_hash<>p_hash THEN RETURN NULL; END IF;
UPDATE public.cloud_verifications SET consumed_at=now() WHERE id=p_id;
RETURN v.phone;
END $$;
REVOKE ALL ON FUNCTION public.consume_cloud_verification(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_cloud_verification(uuid,text) TO service_role;