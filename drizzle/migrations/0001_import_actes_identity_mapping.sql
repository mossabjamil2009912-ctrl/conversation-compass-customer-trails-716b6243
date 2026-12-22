CREATE TABLE public.migration_user_identities (original_user_id uuid PRIMARY KEY REFERENCES public.user_team(id) ON DELETE CASCADE, email text NOT NULL UNIQUE, auth_user_id uuid UNIQUE, linked_at timestamptz);
GRANT ALL ON public.migration_user_identities TO service_role;
ALTER TABLE public.migration_user_identities ENABLE ROW LEVEL SECURITY;
CREATE INDEX migration_identity_auth_idx ON public.migration_user_identities(auth_user_id);
COMMENT ON TABLE public.migration_user_identities IS 'Server-controlled original team identity mapping; populated only from reviewed owner exports. No client read or write access.';