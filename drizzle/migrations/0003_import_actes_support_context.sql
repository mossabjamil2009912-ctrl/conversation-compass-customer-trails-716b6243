ALTER TABLE public.messages ADD COLUMN cloud_system_id uuid REFERENCES public.monitored_systems(id) ON DELETE SET NULL;
CREATE INDEX messages_cloud_system_id_idx ON public.messages(cloud_system_id,created_at);
CREATE OR REPLACE FUNCTION public.send_cloud_support(p_id uuid,p_phone text,p_system uuid,p_text text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE c public.customers; s public.monitored_systems; prior public.messages;
BEGIN
SELECT * INTO s FROM public.monitored_systems WHERE id=p_system AND customer_phone=p_phone;
IF NOT FOUND THEN RAISE EXCEPTION 'Unauthorized'; END IF;
INSERT INTO public.customers(phone,name) VALUES(p_phone,s.customer_name) ON CONFLICT(phone) DO NOTHING;
SELECT * INTO c FROM public.customers WHERE phone=p_phone FOR UPDATE;
SELECT * INTO prior FROM public.messages WHERE id=p_id;
IF FOUND THEN
IF prior.customer_id<>c.id OR prior.cloud_system_id IS DISTINCT FROM p_system OR prior.text<>p_text THEN RAISE EXCEPTION 'Unauthorized'; END IF;
RETURN false;
END IF;
INSERT INTO public.messages(id,customer_id,direction,kind,text,cloud_system_id) VALUES(p_id,c.id,'customer','text',p_text,p_system);
UPDATE public.customers SET app_chat=true,support_mode=true,unread=unread+1,last_message=p_text,last_at=now(),deleted_at=CASE WHEN blocked THEN deleted_at ELSE NULL END WHERE id=c.id;
IF NOT EXISTS(SELECT 1 FROM public.support_tickets WHERE customer_id=c.id AND device=p_system::text AND status<>'resolved') THEN
INSERT INTO public.support_tickets(customer_id,phone,name,device,issue_type,description) VALUES(c.id,p_phone,coalesce(c.name,s.customer_name),p_system::text,'محادثة ACTES Cloud',coalesce(s.customer_name,s.station_id)||' · '||s.station_id||E'\n'||p_text);
END IF;
RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.send_cloud_support(uuid,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.send_cloud_support(uuid,text,uuid,text) TO service_role;