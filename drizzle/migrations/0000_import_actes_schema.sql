CREATE SEQUENCE IF NOT EXISTS public.support_ticket_seq START 1010;
GRANT USAGE ON SEQUENCE public.support_ticket_seq TO service_role;
CREATE TABLE public.app_settings ("key" text NOT NULL, "value" numeric NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, "text_value" text, PRIMARY KEY ("key"));
GRANT ALL ON public.app_settings TO service_role; ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bot_texts ("key" text NOT NULL, "msg_key" text NOT NULL, "kind" text DEFAULT 'text' NOT NULL, "section" text DEFAULT 'رسائل أخرى' NOT NULL, "place" text, "sort" integer DEFAULT 0 NOT NULL, "original" text NOT NULL, "value" text, "btn_id" text, "btn_desc" text, "desc_value" text, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("key"));
GRANT ALL ON public.bot_texts TO service_role; ALTER TABLE public.bot_texts ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bot_steps ("id" text DEFAULT substr(md5((random())::text), 1, 8) NOT NULL, "trigger_key" text, "trigger_id" text, "trigger_title" text, "section" text, "body" text DEFAULT '' NOT NULL, "kind" text DEFAULT 'buttons' NOT NULL, "list_button" text, "options" jsonb DEFAULT '[]'::jsonb NOT NULL, "active" boolean DEFAULT true NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.bot_steps TO service_role; ALTER TABLE public.bot_steps ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.catalog_categories ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "name" text NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.catalog_categories TO service_role; ALTER TABLE public.catalog_categories ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.catalog_items ("key" text NOT NULL, "kind" text DEFAULT 'item' NOT NULL, "category" text DEFAULT 'other' NOT NULL, "category_title" text, "name" text NOT NULL, "unit" text, "price" numeric, "label" text, "pdf_url" text, "specs" jsonb DEFAULT '{}'::jsonb NOT NULL, "active" boolean DEFAULT true NOT NULL, "sort" integer DEFAULT 0 NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, "auto_rules" jsonb DEFAULT '[]'::jsonb NOT NULL, PRIMARY KEY ("key"));
GRANT ALL ON public.catalog_items TO service_role; ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.catalogs ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "title" text NOT NULL, "description" text DEFAULT '' NOT NULL, "keywords" text DEFAULT '' NOT NULL, "category_id" uuid REFERENCES public.catalog_categories("id") ON DELETE SET NULL, "language" text DEFAULT 'ar' NOT NULL, "file_path" text NOT NULL, "cover_path" text, "page_count" integer DEFAULT 0 NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.catalogs TO service_role; ALTER TABLE public.catalogs ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.catalogs("category_id");
CREATE TABLE public.catalog_chunks ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "catalog_id" uuid NOT NULL REFERENCES public.catalogs("id") ON DELETE CASCADE, "page" integer DEFAULT 1 NOT NULL, "content" text NOT NULL, "fts" tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(content,''))) STORED, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.catalog_chunks TO service_role; ALTER TABLE public.catalog_chunks ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.catalog_chunks("catalog_id");
CREATE TABLE public.catalog_profiles ("catalog_id" uuid NOT NULL REFERENCES public.catalogs("id") ON DELETE CASCADE, "summary_ar" text DEFAULT '' NOT NULL, "summary_en" text DEFAULT '' NOT NULL, "specs" jsonb DEFAULT '{}'::jsonb NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("catalog_id"));
GRANT ALL ON public.catalog_profiles TO service_role; ALTER TABLE public.catalog_profiles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.preset_reports ("preset_title" text NOT NULL, "kind" text NOT NULL, "path" text NOT NULL, "file_name" text NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("preset_title","kind"));
GRANT ALL ON public.preset_reports TO service_role; ALTER TABLE public.preset_reports ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.customers ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "phone" text NOT NULL, "name" text, "city" text, "notes" text, "system" text, "last_message" text, "stage" text DEFAULT 'new' NOT NULL, "unread" integer DEFAULT 0 NOT NULL, "last_at" timestamptz DEFAULT now() NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, "bot_paused" boolean DEFAULT false NOT NULL, "deleted_at" timestamptz, "blocked" boolean DEFAULT false NOT NULL, "hidden_before" timestamptz, PRIMARY KEY ("id"));
GRANT ALL ON public.customers TO service_role; ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.customers("phone");
CREATE TABLE public.messages ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "customer_id" uuid NOT NULL REFERENCES public.customers("id") ON DELETE CASCADE, "direction" text DEFAULT 'customer' NOT NULL, "kind" text DEFAULT 'text' NOT NULL, "text" text DEFAULT '' NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, "file_name" text, "media_id" text, "media_url" text, "mime" text, PRIMARY KEY ("id"));
GRANT ALL ON public.messages TO service_role; ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY; CREATE INDEX messages_customer_created_idx ON public.messages (customer_id, created_at);
CREATE TABLE public.quotes ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "quote_no" text DEFAULT ('ACTES-Q-'::text || to_char(now(), 'YYMMDD-HH24MISS'::text)) NOT NULL, "customer_id" uuid REFERENCES public.customers("id") ON DELETE SET NULL, "customer_name" text, "phone" text, "city" text, "items" jsonb DEFAULT '[]'::jsonb NOT NULL, "total" numeric DEFAULT 0 NOT NULL, "notes" text, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.quotes TO service_role; ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.quotes("customer_id");
CREATE TABLE public.orders ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "customer_id" uuid REFERENCES public.customers("id") ON DELETE SET NULL, "phone" text NOT NULL, "name" text, "city" text, "amount" text, "details" text, "invoice_no" text, "method" text, "status" text DEFAULT 'pending' NOT NULL, "decided_at" timestamptz, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.orders TO service_role; ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.orders("customer_id");
CREATE TABLE public.orders_legacy ("id" text NOT NULL, "payload" jsonb DEFAULT '{}'::jsonb NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.orders_legacy TO service_role; ALTER TABLE public.orders_legacy ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.support_tickets ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "ticket_no" text DEFAULT ('ACTES-SUP-'::text || (nextval('public.support_ticket_seq'::regclass))::text) NOT NULL, "customer_id" uuid REFERENCES public.customers("id") ON DELETE SET NULL, "phone" text NOT NULL, "name" text, "city" text, "device" text, "issue_type" text, "description" text, "media_id" text, "media_type" text, "status" text DEFAULT 'open' NOT NULL, "assigned_to" text, "resolved_at" timestamptz, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.support_tickets TO service_role; ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.support_tickets("customer_id");
CREATE TABLE public.report_requests ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "customer_id" uuid REFERENCES public.customers("id") ON DELETE SET NULL, "phone" text NOT NULL, "name" text, "system_label" text, "kind" text DEFAULT 'pvsyst' NOT NULL, "status" text DEFAULT 'pending' NOT NULL, "sent_at" timestamptz, "created_at" timestamptz DEFAULT now() NOT NULL, "file_path" text, "file_name" text, "city" text, "lat" double precision, "lon" double precision, "tilt" double precision, "azimuth" text, "loads" jsonb, PRIMARY KEY ("id"));
GRANT ALL ON public.report_requests TO service_role; ALTER TABLE public.report_requests ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.report_requests("customer_id");
CREATE TABLE public.notifications ("id" text NOT NULL, "payload" jsonb DEFAULT '{}'::jsonb NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.notifications TO service_role; ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bot_button_locks ("context_id" text NOT NULL, "choice" text, "phone" text, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("context_id"));
GRANT ALL ON public.bot_button_locks TO service_role; ALTER TABLE public.bot_button_locks ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.acts_engineers ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "kind" text DEFAULT 'engineer' NOT NULL, "status" text DEFAULT 'pending' NOT NULL, "reject_reason" text, "name" text NOT NULL, "phone" text NOT NULL, "email" text, "photo_url" text, "specialty" text NOT NULL, "university" text, "grad_year" integer, "qualifications" text, "skills" text[] DEFAULT '{}'::text[] NOT NULL, "tools" text[] DEFAULT '{}'::text[] NOT NULL, "services" text[] DEFAULT '{}'::text[] NOT NULL, "years_exp" integer DEFAULT 0 NOT NULL, "projects" jsonb DEFAULT '[]'::jsonb NOT NULL, "governorate" text, "city" text, "bio" text, "created_at" timestamptz DEFAULT now() NOT NULL, "updated_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.acts_engineers TO service_role; ALTER TABLE public.acts_engineers ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.acts_service_requests ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "engineer_id" uuid REFERENCES public.acts_engineers("id") ON DELETE SET NULL, "customer_id" uuid REFERENCES public.customers("id") ON DELETE SET NULL, "name" text, "phone" text NOT NULL, "service" text NOT NULL, "governorate" text, "city" text, "location" text, "description" text DEFAULT '' NOT NULL, "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL, "status" text DEFAULT 'new' NOT NULL, "admin_notes" text, "review_token" text DEFAULT replace((gen_random_uuid())::text, '-'::text, ''::text) NOT NULL, "completed_at" timestamptz, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.acts_service_requests TO service_role; ALTER TABLE public.acts_service_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX ON public.acts_service_requests("engineer_id"); CREATE INDEX ON public.acts_service_requests("customer_id"); CREATE UNIQUE INDEX ON public.acts_service_requests("review_token");
CREATE TABLE public.acts_reviews ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "request_id" uuid NOT NULL UNIQUE REFERENCES public.acts_service_requests("id") ON DELETE CASCADE, "engineer_id" uuid NOT NULL REFERENCES public.acts_engineers("id") ON DELETE CASCADE, "rating" integer NOT NULL, "quality" integer NOT NULL, "punctuality" integer NOT NULL, "professionalism" integer NOT NULL, "responsiveness" integer NOT NULL, "comment" text, "reviewer_name" text, "hidden" boolean DEFAULT false NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.acts_reviews TO service_role; ALTER TABLE public.acts_reviews ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.acts_reviews("engineer_id");
CREATE TABLE public.acts_review_reports ("id" uuid DEFAULT gen_random_uuid() NOT NULL, "review_id" uuid NOT NULL REFERENCES public.acts_reviews("id") ON DELETE CASCADE, "reason" text NOT NULL, "resolved" boolean DEFAULT false NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("id"));
GRANT ALL ON public.acts_review_reports TO service_role; ALTER TABLE public.acts_review_reports ENABLE ROW LEVEL SECURITY; CREATE INDEX ON public.acts_review_reports("review_id");
CREATE INDEX catalog_chunks_fts_idx ON public.catalog_chunks USING gin (fts);
CREATE OR REPLACE FUNCTION public.acts_review_after_done() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.acts_service_requests WHERE id = NEW.request_id AND status = 'done') THEN
    RAISE EXCEPTION 'Review allowed only after the request is done';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER acts_reviews_require_done BEFORE INSERT ON public.acts_reviews FOR EACH ROW EXECUTE FUNCTION public.acts_review_after_done();
CREATE OR REPLACE FUNCTION public.search_catalog_chunks(q text, lim integer DEFAULT 8)
RETURNS TABLE(catalog_id uuid, title text, page integer, content text, score real)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT c.catalog_id, k.title, c.page, c.content, ts_rank(c.fts, websearch_to_tsquery('simple', q)) AS score
  FROM public.catalog_chunks c JOIN public.catalogs k ON k.id = c.catalog_id
  WHERE c.fts @@ websearch_to_tsquery('simple', q) OR c.content ILIKE '%' || q || '%'
  ORDER BY score DESC LIMIT greatest(1, least(coalesce(lim, 8), 50));
$$;
REVOKE EXECUTE ON FUNCTION public.search_catalog_chunks(text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_catalog_chunks(text, integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.acts_review_after_done() FROM public, anon, authenticated;
ALTER TABLE public.acts_engineers ADD COLUMN IF NOT EXISTS added_via text;
ALTER TABLE public.acts_engineers ADD COLUMN IF NOT EXISTS extra_locations text[] DEFAULT '{}'::text[] NOT NULL;
CREATE TABLE public.acts_options ("kind" text NOT NULL, "value" text NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL, PRIMARY KEY ("kind","value"));
GRANT ALL ON public.acts_options TO service_role;
ALTER TABLE public.acts_options ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.study_sms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  phone text NOT NULL,
  customer text,
  status text NOT NULL DEFAULT 'pending',
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.study_sms TO service_role;
ALTER TABLE public.study_sms ENABLE ROW LEVEL SECURITY;
CREATE INDEX study_sms_phone_created_idx ON public.study_sms (phone, created_at DESC);

CREATE TABLE public.user_team (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_team_phone_key UNIQUE (phone)
);
GRANT ALL ON public.user_team TO service_role;
ALTER TABLE public.user_team ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ADD COLUMN created_by_team_id uuid REFERENCES public.user_team(id) ON DELETE SET NULL;
CREATE INDEX quotes_created_by_team_idx ON public.quotes(created_by_team_id);

ALTER TABLE public.quotes ADD COLUMN created_via text;

ALTER TABLE public.study_sms ADD COLUMN kind text NOT NULL DEFAULT 'system';
ALTER TABLE public.study_sms ADD COLUMN send_after timestamptz;
CREATE INDEX study_sms_due_idx ON public.study_sms (send_after) WHERE status = 'pending' AND send_after IS NOT NULL;

COMMENT ON SCHEMA public IS 'Conversation Compass Customer Trails';

CREATE TABLE public.monitored_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone text NOT NULL DEFAULT '',
  customer_name text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT '',
  station_id text NOT NULL DEFAULT '',
  serial text NOT NULL DEFAULT '',
  expected_daily_kwh numeric,
  tariff_per_kwh numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  sms_alerts boolean NOT NULL DEFAULT false,
  weekly_report boolean NOT NULL DEFAULT false
);
GRANT ALL ON public.monitored_systems TO service_role;
ALTER TABLE public.monitored_systems ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.noc_presentations (
  id text NOT NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);
GRANT ALL ON public.noc_presentations TO service_role;
ALTER TABLE public.noc_presentations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.station_noc_metadata (
  system_id uuid NOT NULL,
  city text,
  vital boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  PRIMARY KEY (system_id)
);
GRANT ALL ON public.station_noc_metadata TO service_role;
ALTER TABLE public.station_noc_metadata ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.station_portal_links (
  id text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);
GRANT ALL ON public.station_portal_links TO service_role;
ALTER TABLE public.station_portal_links ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.station_reports (
  id text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id)
);
GRANT ALL ON public.station_reports TO service_role;
ALTER TABLE public.station_reports ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.catalogs ADD COLUMN IF NOT EXISTS file_sha256 text;
ALTER TABLE public.catalogs ADD COLUMN IF NOT EXISTS source_id text;
ALTER TABLE public.catalogs ADD COLUMN IF NOT EXISTS source_rev text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS app_chat boolean NOT NULL DEFAULT false;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS support_mode boolean NOT NULL DEFAULT false;

CREATE SEQUENCE IF NOT EXISTS public.system_readings_id_seq;
CREATE TABLE public.customer_push_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone text NOT NULL, token text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.support_devices (device_id text PRIMARY KEY,phone text NOT NULL,name text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.system_alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), system_id uuid NOT NULL, kind text NOT NULL, detail text NOT NULL DEFAULT '', opened_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE TABLE public.system_daily (system_id uuid NOT NULL, day date NOT NULL,pv_kwh numeric NOT NULL DEFAULT 0,expected_kwh numeric,empty_at timestamptz,PRIMARY KEY(system_id,day));
CREATE TABLE public.system_readings (id bigint PRIMARY KEY DEFAULT nextval('public.system_readings_id_seq'),system_id uuid NOT NULL,ts timestamptz NOT NULL,pv_kw numeric,load_kw numeric,grid_kw numeric,soc numeric,battery_v numeric,day_pv_kwh numeric,fault_codes text[] NOT NULL DEFAULT '{}',battery_kw numeric,UNIQUE(system_id,ts));
CREATE TABLE public.station_sms (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),system_id uuid NOT NULL REFERENCES public.monitored_systems(id) ON DELETE CASCADE,event_key text NOT NULL UNIQUE,kind text NOT NULL,phone text NOT NULL,body text NOT NULL,status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,error text,next_attempt_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.catalog_sync_skips (source_id text PRIMARY KEY,source_rev text,reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.customer_push_tokens,public.support_devices,public.system_alerts,public.system_daily,public.system_readings,public.station_sms,public.catalog_sync_skips TO service_role;
GRANT ALL ON SEQUENCE public.system_readings_id_seq TO service_role;
ALTER TABLE public.customer_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.station_sms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_sync_skips ENABLE ROW LEVEL SECURITY;
CREATE INDEX customer_push_tokens_phone_idx ON public.customer_push_tokens(phone);
CREATE INDEX system_readings_sys_ts_idx ON public.system_readings(system_id,ts DESC);
CREATE UNIQUE INDEX system_alerts_open_idx ON public.system_alerts(system_id,kind) WHERE resolved_at IS NULL;
CREATE INDEX station_sms_system_idx ON public.station_sms(system_id);
CREATE INDEX station_sms_pending_idx ON public.station_sms(status,next_attempt_at);
ALTER TABLE public.station_reports ADD COLUMN system_id uuid REFERENCES public.monitored_systems(id) ON DELETE CASCADE,ADD COLUMN week_end date,ADD COLUMN code text,ADD COLUMN snapshot jsonb,ADD COLUMN expires_at timestamptz;
CREATE UNIQUE INDEX station_reports_code_idx ON public.station_reports(code);
CREATE UNIQUE INDEX station_reports_week_idx ON public.station_reports(system_id,week_end);
CREATE INDEX station_reports_system_idx ON public.station_reports(system_id);
ALTER TABLE public.station_portal_links ADD COLUMN system_id uuid REFERENCES public.monitored_systems(id) ON DELETE CASCADE,ADD COLUMN token_hash text,ADD COLUMN customer_phone text,ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;
CREATE UNIQUE INDEX station_portal_links_token_idx ON public.station_portal_links(token_hash);
CREATE INDEX station_portal_links_system_idx ON public.station_portal_links(system_id,created_at DESC);
CREATE UNIQUE INDEX catalogs_source_id_key ON public.catalogs(source_id);
CREATE INDEX catalogs_file_sha256_idx ON public.catalogs(file_sha256);
CREATE TABLE public.telemetry_poll_state (id text PRIMARY KEY,last_polled_at timestamptz NOT NULL DEFAULT '-infinity');
GRANT ALL ON public.telemetry_poll_state TO service_role;
ALTER TABLE public.telemetry_poll_state ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telemetry_poll_state(id) VALUES('fleet');
CREATE OR REPLACE FUNCTION public.reserve_telemetry_poll() RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$ DECLARE reserved boolean; BEGIN UPDATE public.telemetry_poll_state SET last_polled_at=now() WHERE id='fleet' AND last_polled_at < now()-interval '5 minutes' RETURNING true INTO reserved; RETURN coalesce(reserved,false); END $$;
REVOKE ALL ON FUNCTION public.reserve_telemetry_poll() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_telemetry_poll() TO service_role;

CREATE TABLE public.telemetry_request_state (key text PRIMARY KEY,next_allowed_at timestamptz NOT NULL);
GRANT ALL ON public.telemetry_request_state TO service_role;
ALTER TABLE public.telemetry_request_state ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.reserve_telemetry_poll() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE accepted boolean; BEGIN INSERT INTO public.telemetry_request_state(key,next_allowed_at) VALUES ('poll',now()+interval '7 minutes') ON CONFLICT(key) DO UPDATE SET next_allowed_at=EXCLUDED.next_allowed_at WHERE telemetry_request_state.next_allowed_at<=now() RETURNING true INTO accepted; RETURN coalesce(accepted,false); END; $$;
REVOKE ALL ON FUNCTION public.reserve_telemetry_poll() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_telemetry_poll() TO service_role;
COMMENT ON TABLE public.telemetry_poll_state IS 'DEPRECATED: source uses telemetry_request_state for reservations.';
CREATE FUNCTION public.patch_noc_presentation(patch jsonb) RETURNS void LANGUAGE sql SET search_path=public AS $$ UPDATE public.noc_presentations SET settings=settings || patch,updated_at=now() WHERE id='wallboard'; $$;
REVOKE ALL ON FUNCTION public.patch_noc_presentation(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.patch_noc_presentation(jsonb) TO service_role;

ALTER TABLE public.station_portal_links ALTER COLUMN id SET DEFAULT gen_random_uuid()::text,ALTER COLUMN system_id SET NOT NULL,ALTER COLUMN token_hash SET NOT NULL,ALTER COLUMN customer_phone SET NOT NULL,ALTER COLUMN expires_at SET NOT NULL;
ALTER TABLE public.station_reports ALTER COLUMN id SET DEFAULT gen_random_uuid()::text,ALTER COLUMN system_id SET NOT NULL,ALTER COLUMN week_end SET NOT NULL,ALTER COLUMN code SET NOT NULL,ALTER COLUMN snapshot SET NOT NULL,ALTER COLUMN expires_at SET NOT NULL;

CREATE TABLE public.assistant_quote_sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), state jsonb NOT NULL DEFAULT '{"answers":[]}', facts jsonb NOT NULL DEFAULT '[]', quote_id uuid REFERENCES public.quotes(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()); CREATE INDEX assistant_quote_sessions_quote_idx ON public.assistant_quote_sessions(quote_id); GRANT ALL ON public.assistant_quote_sessions TO service_role; ALTER TABLE public.assistant_quote_sessions ENABLE ROW LEVEL SECURITY; CREATE TABLE public.assistant_study_requests (code text PRIMARY KEY, session_id uuid NOT NULL UNIQUE REFERENCES public.assistant_quote_sessions(id), storage_path text NOT NULL, ready boolean NOT NULL DEFAULT false, recipient text, inbound_id text UNIQUE, send_after timestamptz, status text NOT NULL DEFAULT 'awaiting_code', provider_id text, error text, created_at timestamptz NOT NULL DEFAULT now()); CREATE INDEX assistant_study_session_idx ON public.assistant_study_requests(session_id); CREATE INDEX assistant_study_due_idx ON public.assistant_study_requests(status,send_after); GRANT ALL ON public.assistant_study_requests TO service_role; ALTER TABLE public.assistant_study_requests ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.finish_assistant_quote(session_key uuid, quote_lines jsonb, quote_notes text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE existing uuid; qid uuid; num text; BEGIN SELECT quote_id INTO existing FROM public.assistant_quote_sessions WHERE id=session_key FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Session unavailable'; END IF; IF existing IS NOT NULL THEN SELECT quote_no INTO num FROM public.quotes WHERE id=existing; RETURN num; END IF; INSERT INTO public.quotes(customer_name,phone,city,notes,items,total,created_via) VALUES(NULL,NULL,NULL,quote_notes,quote_lines,(SELECT sum((x->>'price')::numeric*(x->>'qty')::numeric) FROM jsonb_array_elements(quote_lines) x),'customer') RETURNING id,quote_no INTO qid,num; UPDATE public.assistant_quote_sessions SET quote_id=qid WHERE id=session_key; RETURN num; END $$; REVOKE ALL ON FUNCTION public.finish_assistant_quote(uuid,jsonb,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.finish_assistant_quote(uuid,jsonb,text) TO service_role;

ALTER TABLE public.assistant_quote_sessions ADD COLUMN conversation_context jsonb NOT NULL DEFAULT '{}', ADD COLUMN revision_key text; CREATE UNIQUE INDEX assistant_quote_revision_key_idx ON public.assistant_quote_sessions(revision_key) WHERE revision_key IS NOT NULL; CREATE FUNCTION public.finish_assistant_quote_revision(session_key uuid, expected_updated timestamptz, quote_lines jsonb, quote_notes text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE existing uuid; stamp timestamptz; qid uuid; num text; BEGIN SELECT quote_id, updated_at INTO existing, stamp FROM public.assistant_quote_sessions WHERE id=session_key FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Session unavailable'; END IF; IF stamp IS DISTINCT FROM expected_updated THEN RAISE EXCEPTION 'Session changed'; END IF; IF existing IS NOT NULL THEN SELECT quote_no INTO num FROM public.quotes WHERE id=existing; RETURN num; END IF; INSERT INTO public.quotes(customer_name,phone,city,notes,items,total,created_via) VALUES(NULL,NULL,NULL,quote_notes,quote_lines,(SELECT sum((x->>'price')::numeric*(x->>'qty')::numeric) FROM jsonb_array_elements(quote_lines) x),'customer') RETURNING id,quote_no INTO qid,num; UPDATE public.assistant_quote_sessions SET quote_id=qid WHERE id=session_key; RETURN num; END $$; REVOKE ALL ON FUNCTION public.finish_assistant_quote_revision(uuid,timestamptz,jsonb,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.finish_assistant_quote_revision(uuid,timestamptz,jsonb,text) TO service_role;

ALTER TABLE public.assistant_quote_sessions ADD CONSTRAINT assistant_quote_revision_key_unique UNIQUE (revision_key);

CREATE TABLE public.customer_document_requests (code text PRIMARY KEY, fingerprint text NOT NULL UNIQUE, quote_id uuid REFERENCES public.quotes(id), kind text NOT NULL CHECK (kind IN ('quote','catalogs','pvsyst','sld','feas')), snapshot jsonb NOT NULL, recipient text, inbound_id text, send_after timestamptz, storage_path text NOT NULL, ready boolean NOT NULL DEFAULT false, status text NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared','queued','sending','accepted','failed')), provider_id text, error text, created_at timestamptz NOT NULL DEFAULT now()); CREATE INDEX customer_document_requests_quote_idx ON public.customer_document_requests(quote_id); CREATE INDEX customer_document_requests_due_idx ON public.customer_document_requests(status,send_after); GRANT ALL ON public.customer_document_requests TO service_role; ALTER TABLE public.customer_document_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service manages customer documents" ON storage.objects FOR ALL TO service_role USING (bucket_id = 'customer-documents') WITH CHECK (bucket_id = 'customer-documents');
CREATE POLICY "Service manages imported ACTES files" ON storage.objects FOR ALL TO service_role USING (bucket_id IN ('study-files','crm-attachments','catalogs')) WITH CHECK (bucket_id IN ('study-files','crm-attachments','catalogs'));
CREATE OR REPLACE FUNCTION public.claim_telemetry_poll(p_manual boolean, p_lock_until timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
PERFORM pg_advisory_xact_lock(918273645);
IF EXISTS (SELECT 1 FROM public.telemetry_request_state WHERE key='poll-running' AND next_allowed_at>now()) THEN RETURN false; END IF;
IF EXISTS (SELECT 1 FROM public.telemetry_request_state WHERE key=CASE WHEN p_manual THEN 'poll-manual' ELSE 'poll' END AND next_allowed_at>now()) THEN RETURN false; END IF;
INSERT INTO public.telemetry_request_state(key,next_allowed_at) VALUES ('poll-running',p_lock_until),('poll',now()+interval '4 minutes'),('poll-manual',now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET next_allowed_at=EXCLUDED.next_allowed_at;
RETURN true; END; $$;
REVOKE ALL ON FUNCTION public.claim_telemetry_poll(boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telemetry_poll(boolean,timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.release_telemetry_poll(p_lock_until timestamptz) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ DELETE FROM public.telemetry_request_state WHERE key='poll-running' AND next_allowed_at=p_lock_until; $$;
REVOKE ALL ON FUNCTION public.release_telemetry_poll(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.release_telemetry_poll(timestamptz) TO service_role;
CREATE OR REPLACE FUNCTION public.reserve_telemetry_poll() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE accepted boolean; BEGIN INSERT INTO public.telemetry_request_state(key,next_allowed_at) VALUES ('poll',now()+interval '4 minutes') ON CONFLICT(key) DO UPDATE SET next_allowed_at=EXCLUDED.next_allowed_at WHERE telemetry_request_state.next_allowed_at<=now() RETURNING true INTO accepted; RETURN coalesce(accepted,false); END; $$;
CREATE OR REPLACE FUNCTION public.reserve_telemetry_poll() RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT public.claim_telemetry_poll(false, now()+interval '4 minutes'); $$;
REVOKE ALL ON FUNCTION public.reserve_telemetry_poll() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_telemetry_poll() TO service_role;
CREATE OR REPLACE FUNCTION public.claim_telemetry_poll(p_manual boolean, p_lock_until timestamptz) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
PERFORM pg_advisory_xact_lock(918273645);
IF EXISTS (SELECT 1 FROM public.telemetry_request_state WHERE key='poll-running' AND next_allowed_at>now()) THEN RETURN false; END IF;
IF EXISTS (SELECT 1 FROM public.telemetry_request_state WHERE key=CASE WHEN p_manual THEN 'poll-manual' ELSE 'poll' END AND next_allowed_at>now()) THEN RETURN false; END IF;
INSERT INTO public.telemetry_request_state(key,next_allowed_at) VALUES ('poll-running',p_lock_until),('poll-manual',now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET next_allowed_at=EXCLUDED.next_allowed_at;
IF NOT p_manual THEN INSERT INTO public.telemetry_request_state(key,next_allowed_at) VALUES ('poll',now()+interval '4 minutes') ON CONFLICT(key) DO UPDATE SET next_allowed_at=EXCLUDED.next_allowed_at; END IF;
RETURN true; END; $$;
REVOKE ALL ON FUNCTION public.claim_telemetry_poll(boolean,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telemetry_poll(boolean,timestamptz) TO service_role;