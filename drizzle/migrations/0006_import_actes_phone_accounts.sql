CREATE TABLE public.cloud_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone text NOT NULL UNIQUE, username text NOT NULL, display_name text NOT NULL, account_type text NOT NULL DEFAULT 'owner', password_hash text NOT NULL, session_version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.cloud_accounts TO service_role;
ALTER TABLE public.cloud_accounts ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.cloud_login_attempts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone_hash text NOT NULL, requester_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.cloud_login_attempts TO service_role;
ALTER TABLE public.cloud_login_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX cloud_login_phone_idx ON public.cloud_login_attempts(phone_hash,created_at);
CREATE INDEX cloud_login_requester_idx ON public.cloud_login_attempts(requester_hash,created_at);
CREATE OR REPLACE FUNCTION public.reserve_cloud_login(p_phone text,p_requester text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
PERFORM pg_advisory_xact_lock(91834653);
IF length(p_phone)<>64 OR length(p_requester)<>64 THEN RETURN false; END IF;
IF (SELECT count(*) FROM public.cloud_login_attempts WHERE phone_hash=p_phone AND created_at>now()-interval '15 minutes')>=5 OR (SELECT count(*) FROM public.cloud_login_attempts WHERE requester_hash=p_requester AND created_at>now()-interval '15 minutes')>=10 THEN RETURN false; END IF;
INSERT INTO public.cloud_login_attempts(phone_hash,requester_hash) VALUES(p_phone,p_requester); RETURN true; END $$;
REVOKE ALL ON FUNCTION public.reserve_cloud_login(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cloud_login(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.save_cloud_account(p_phone text,p_hash text,p_username text,p_name text,p_type text,p_mode text) RETURNS integer LANGUAGE plpgsql SET search_path=public AS $$ DECLARE v integer; BEGIN
PERFORM pg_advisory_xact_lock(hashtext(p_phone));
IF NOT EXISTS(SELECT 1 FROM public.monitored_systems WHERE customer_phone=p_phone) OR p_type NOT IN ('owner','installer') OR p_mode NOT IN ('register','reset') THEN RAISE EXCEPTION 'Invalid account'; END IF;
IF p_mode='register' THEN INSERT INTO public.cloud_accounts(phone,username,display_name,account_type,password_hash) VALUES(p_phone,p_username,p_name,p_type,p_hash) RETURNING session_version INTO v;
ELSE UPDATE public.cloud_accounts SET password_hash=p_hash,session_version=session_version+1 WHERE phone=p_phone RETURNING session_version INTO v; IF v IS NULL THEN RAISE EXCEPTION 'Account unavailable'; END IF; END IF; RETURN v; END $$;
REVOKE ALL ON FUNCTION public.save_cloud_account(text,text,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_cloud_account(text,text,text,text,text,text) TO service_role;