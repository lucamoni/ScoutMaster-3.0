BEGIN;
CREATE TABLE public.richieste_restituzioni_capi (
 id uuid PRIMARY KEY,
 quota_id uuid NOT NULL REFERENCES public.quote_anticipi_capi(id) ON DELETE RESTRICT,
 requested_by uuid NOT NULL,
 requested_by_name text NOT NULL CHECK(length(btrim(requested_by_name)) BETWEEN 1 AND 200),
 importo numeric(12,2) NOT NULL CHECK(importo>0),
 data date NOT NULL,
 metodo text NOT NULL CHECK(metodo IN('Contanti','Carta','Bonifico')),
 stato text NOT NULL DEFAULT 'IN_ATTESA' CHECK(stato IN('IN_ATTESA','APPROVATA','RIFIUTATA','ANNULLATA')),
 validated_by uuid,
 validated_by_name text,
 validated_at timestamptz,
 return_id uuid UNIQUE REFERENCES public.restituzioni_capi(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((stato='APPROVATA')=(return_id IS NOT NULL AND validated_by IS NOT NULL AND validated_by_name IS NOT NULL AND validated_at IS NOT NULL)),
 CHECK(stato<>'RIFIUTATA' OR (validated_by IS NOT NULL AND validated_by_name IS NOT NULL AND validated_at IS NOT NULL))
);
CREATE INDEX richieste_restituzioni_capi_quota ON public.richieste_restituzioni_capi(quota_id,stato,created_at DESC);
CREATE INDEX richieste_restituzioni_capi_actor ON public.richieste_restituzioni_capi(requested_by,stato);
ALTER TABLE public.richieste_restituzioni_capi ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.richieste_restituzioni_capi FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.richieste_restituzioni_capi TO service_role;
CREATE OR REPLACE FUNCTION public.request_staff_return(p_id uuid,p_quota uuid,p_actor uuid,p_actor_name text,p_amount numeric,p_date date,p_method text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE quota public.quote_anticipi_capi; req public.anticipi_capi; returned numeric; pending numeric;
BEGIN
 IF p_actor IS NULL OR p_actor_name IS NULL OR length(btrim(p_actor_name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Richiedente non valido'; END IF;
 SELECT * INTO quota FROM public.quote_anticipi_capi WHERE id=p_quota FOR UPDATE;
 IF quota.id IS NULL THEN RAISE EXCEPTION 'Quota non trovata'; END IF;
 SELECT * INTO req FROM public.anticipi_capi WHERE id=quota.anticipo_id;
 IF p_date IS NULL OR p_date<req.data_spesa OR p_date>(pg_catalog.now() AT TIME ZONE 'Europe/Rome')::date OR p_method IS NULL OR p_method NOT IN('Contanti','Carta','Bonifico') THEN RAISE EXCEPTION 'Data o metodo non validi'; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount<>round(p_amount,2) THEN RAISE EXCEPTION 'Importo non valido'; END IF;
 SELECT coalesce(sum(importo),0) INTO returned FROM public.restituzioni_capi WHERE quota_id=p_quota;
 SELECT coalesce(sum(importo),0) INTO pending FROM public.richieste_restituzioni_capi WHERE quota_id=p_quota AND stato='IN_ATTESA';
 IF p_amount>quota.quota-returned-pending THEN RAISE EXCEPTION 'Importo superiore al residuo disponibile, incluse le richieste in attesa'; END IF;
 INSERT INTO public.richieste_restituzioni_capi(id,quota_id,requested_by,requested_by_name,importo,data,metodo)
 VALUES(p_id,p_quota,p_actor,p_actor_name,p_amount,p_date,p_method);
 RETURN p_id;
END $$;
CREATE OR REPLACE FUNCTION public.review_staff_return_request(p_id uuid,p_actor uuid,p_actor_name text,p_approve boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE req public.richieste_restituzioni_capi; movement uuid; return_id uuid;
BEGIN
 IF p_actor IS NULL OR p_actor_name IS NULL OR length(btrim(p_actor_name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Validatore non valido'; END IF;
 SELECT * INTO req FROM public.richieste_restituzioni_capi WHERE id=p_id FOR UPDATE;
 IF req.id IS NULL THEN RAISE EXCEPTION 'Richiesta non trovata'; END IF;
 IF req.stato<>'IN_ATTESA' THEN RAISE EXCEPTION 'Richiesta già gestita'; END IF;
 IF NOT p_approve THEN
  UPDATE public.richieste_restituzioni_capi SET stato='RIFIUTATA',validated_by=p_actor,validated_by_name=p_actor_name,validated_at=pg_catalog.now() WHERE id=p_id;
  RETURN NULL;
 END IF;
 return_id:=pg_catalog.gen_random_uuid();
 movement:=public.record_staff_return(return_id,req.quota_id,p_actor,p_actor_name,req.importo,req.data,req.metodo);
 UPDATE public.richieste_restituzioni_capi SET stato='APPROVATA',validated_by=p_actor,validated_by_name=p_actor_name,validated_at=pg_catalog.now(),return_id=return_id WHERE id=p_id;
 RETURN movement;
END $$;
REVOKE ALL ON FUNCTION public.request_staff_return(uuid,uuid,uuid,text,numeric,date,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.review_staff_return_request(uuid,uuid,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_staff_return(uuid,uuid,uuid,text,numeric,date,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_staff_return_request(uuid,uuid,text,boolean) TO service_role;

COMMIT;