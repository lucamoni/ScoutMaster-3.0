BEGIN;

-- Reconcile the payment audit objects already used by the live database
-- with the tracked migration history. This migration is safe to re-run.
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  transaction_id bigint NOT NULL DEFAULT txid_current(),
  actor_id uuid,
  source_table text NOT NULL CHECK (source_table IN (
    'ragazzi', 'ragazzi_anni', 'quote_mensili',
    'partecipazioni_eventi', 'registro_spese', 'api_sync'
  )),
  source_id uuid NOT NULL,
  operation text NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE', 'SYNC')),
  ragazzo_id uuid,
  evento_id uuid,
  quota_mensile_id uuid,
  movimento_id uuid,
  paid_before boolean,
  paid_after boolean,
  amount_before numeric,
  amount_after numeric,
  method_before text,
  method_after text,
  before_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  outcome text NOT NULL DEFAULT 'SUCCESS' CHECK (outcome IN ('SUCCESS', 'FAILED')),
  error_message text
);

ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payment_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.payment_audit_logs TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.payment_audit_logs_id_seq TO service_role;

CREATE INDEX IF NOT EXISTS payment_audit_logs_created_at_idx
  ON public.payment_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS payment_audit_logs_evento_created_at_idx
  ON public.payment_audit_logs (evento_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_audit_logs_ragazzo_created_at_idx
  ON public.payment_audit_logs (ragazzo_id, created_at DESC);

CREATE OR REPLACE FUNCTION private.capture_payment_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  old_row jsonb := CASE WHEN TG_OP = 'INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  new_row jsonb := CASE WHEN TG_OP = 'DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
  snapshot_before jsonb;
  snapshot_after jsonb;
  source_uuid uuid;
  boy_uuid uuid;
  event_uuid uuid;
  monthly_uuid uuid;
  movement_uuid uuid;
  paid_old boolean;
  paid_new boolean;
  amount_old numeric;
  amount_new numeric;
  method_old text;
  method_new text;
BEGIN
  source_uuid := COALESCE(
    NULLIF(new_row ->> 'id', '')::uuid,
    NULLIF(old_row ->> 'id', '')::uuid,
    NULLIF(new_row ->> 'ragazzo_id', '')::uuid,
    NULLIF(old_row ->> 'ragazzo_id', '')::uuid
  );
  boy_uuid := COALESCE(NULLIF(new_row ->> 'ragazzo_id', '')::uuid, NULLIF(old_row ->> 'ragazzo_id', '')::uuid);
  IF TG_TABLE_NAME IN ('ragazzi', 'ragazzi_anni') THEN boy_uuid := source_uuid; END IF;
  event_uuid := COALESCE(NULLIF(new_row ->> 'evento_id', '')::uuid, NULLIF(old_row ->> 'evento_id', '')::uuid);
  monthly_uuid := CASE WHEN TG_TABLE_NAME = 'quote_mensili'
    THEN source_uuid
    ELSE COALESCE(NULLIF(new_row ->> 'quota_mensile_id', '')::uuid, NULLIF(old_row ->> 'quota_mensile_id', '')::uuid) END;
  movement_uuid := CASE WHEN TG_TABLE_NAME = 'registro_spese' THEN source_uuid
    ELSE COALESCE(NULLIF(new_row ->> 'partecipazione_evento_id', '')::uuid, NULLIF(old_row ->> 'partecipazione_evento_id', '')::uuid) END;

  IF TG_TABLE_NAME = 'registro_spese' AND COALESCE(NULLIF(new_row ->> 'partecipazione_evento_id', '')::uuid, NULLIF(old_row ->> 'partecipazione_evento_id', '')::uuid) IS NOT NULL THEN
    SELECT p.evento_id, p.ragazzo_id
    INTO event_uuid, boy_uuid
    FROM public.partecipazioni_eventi AS p
    WHERE p.id = COALESCE(NULLIF(new_row ->> 'partecipazione_evento_id', '')::uuid, NULLIF(old_row ->> 'partecipazione_evento_id', '')::uuid);
    IF NOT FOUND THEN
      boy_uuid := COALESCE(NULLIF(new_row ->> 'ragazzo_id', '')::uuid, NULLIF(old_row ->> 'ragazzo_id', '')::uuid);
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'partecipazioni_eventi' THEN
    paid_old := NULLIF(old_row ->> 'riscosso', '')::boolean;
    paid_new := NULLIF(new_row ->> 'riscosso', '')::boolean;
    amount_old := NULLIF(old_row ->> 'quota_dovuta', '')::numeric;
    amount_new := NULLIF(new_row ->> 'quota_dovuta', '')::numeric;
    method_old := old_row ->> 'metodo_pagamento';
    method_new := new_row ->> 'metodo_pagamento';
    snapshot_before := jsonb_build_object('stato_presenza', old_row -> 'stato_presenza', 'riscosso', old_row -> 'riscosso', 'quota_dovuta', old_row -> 'quota_dovuta', 'metodo_pagamento', old_row -> 'metodo_pagamento');
    snapshot_after := jsonb_build_object('stato_presenza', new_row -> 'stato_presenza', 'riscosso', new_row -> 'riscosso', 'quota_dovuta', new_row -> 'quota_dovuta', 'metodo_pagamento', new_row -> 'metodo_pagamento');
  ELSIF TG_TABLE_NAME = 'quote_mensili' THEN
    snapshot_before := old_row - 'created_at' - 'updated_at';
    snapshot_after := new_row - 'created_at' - 'updated_at';
    amount_old := NULLIF(old_row ->> 'importo_mensile', '')::numeric;
    amount_new := NULLIF(new_row ->> 'importo_mensile', '')::numeric;
  ELSIF TG_TABLE_NAME = 'ragazzi_anni' THEN
    paid_old := NULLIF(old_row -> 'snapshot' ->> 'quota_censimento', '')::boolean;
    paid_new := NULLIF(new_row -> 'snapshot' ->> 'quota_censimento', '')::boolean;
    amount_old := NULLIF(old_row -> 'snapshot' ->> 'importo_censimento', '')::numeric;
    amount_new := NULLIF(new_row -> 'snapshot' ->> 'importo_censimento', '')::numeric;
    snapshot_before := jsonb_build_object('anno_scout', old_row -> 'anno_scout', 'quota_censimento', old_row -> 'snapshot' -> 'quota_censimento', 'importo_censimento', old_row -> 'snapshot' -> 'importo_censimento');
    snapshot_after := jsonb_build_object('anno_scout', new_row -> 'anno_scout', 'quota_censimento', new_row -> 'snapshot' -> 'quota_censimento', 'importo_censimento', new_row -> 'snapshot' -> 'importo_censimento');
  ELSIF TG_TABLE_NAME = 'ragazzi' THEN
    paid_old := NULLIF(old_row ->> 'quota_censimento', '')::boolean;
    paid_new := NULLIF(new_row ->> 'quota_censimento', '')::boolean;
    amount_old := NULLIF(old_row ->> 'importo_censimento', '')::numeric;
    amount_new := NULLIF(new_row ->> 'importo_censimento', '')::numeric;
    snapshot_before := jsonb_build_object('quota_censimento', old_row -> 'quota_censimento', 'importo_censimento', old_row -> 'importo_censimento');
    snapshot_after := jsonb_build_object('quota_censimento', new_row -> 'quota_censimento', 'importo_censimento', new_row -> 'importo_censimento');
  ELSE
    boy_uuid := COALESCE(boy_uuid, NULLIF(new_row ->> 'ragazzo_id', '')::uuid, NULLIF(old_row ->> 'ragazzo_id', '')::uuid);
    amount_old := NULLIF(old_row ->> 'importo', '')::numeric;
    amount_new := NULLIF(new_row ->> 'importo', '')::numeric;
    method_old := old_row ->> 'metodo';
    method_new := new_row ->> 'metodo';
    snapshot_before := jsonb_build_object('importo', old_row -> 'importo', 'metodo', old_row -> 'metodo', 'voce_spesa', old_row -> 'voce_spesa', 'tipo_movimento', old_row -> 'tipo_movimento', 'data', old_row -> 'data', 'quota_mensile_id', old_row -> 'quota_mensile_id', 'riferimento_quota', old_row -> 'riferimento_quota', 'partecipazione_evento_id', old_row -> 'partecipazione_evento_id', 'riferimento_censimento_anno', old_row -> 'riferimento_censimento_anno', 'momento_anno', old_row -> 'momento_anno');
    snapshot_after := jsonb_build_object('importo', new_row -> 'importo', 'metodo', new_row -> 'metodo', 'voce_spesa', new_row -> 'voce_spesa', 'tipo_movimento', new_row -> 'tipo_movimento', 'data', new_row -> 'data', 'quota_mensile_id', new_row -> 'quota_mensile_id', 'riferimento_quota', new_row -> 'riferimento_quota', 'partecipazione_evento_id', new_row -> 'partecipazione_evento_id', 'riferimento_censimento_anno', new_row -> 'riferimento_censimento_anno', 'momento_anno', new_row -> 'momento_anno');
  END IF;

  INSERT INTO public.payment_audit_logs (
    transaction_id, actor_id, source_table, source_id, operation,
    ragazzo_id, evento_id, quota_mensile_id, movimento_id,
    paid_before, paid_after, amount_before, amount_after, method_before, method_after,
    before_data, after_data
  ) VALUES (
    txid_current(), auth.uid(), TG_TABLE_NAME, source_uuid, TG_OP,
    boy_uuid, event_uuid, monthly_uuid, movement_uuid,
    paid_old, paid_new, amount_old, amount_new, method_old, method_new,
    COALESCE(snapshot_before, '{}'::jsonb), COALESCE(snapshot_after, '{}'::jsonb)
  );
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$function$;

REVOKE ALL ON FUNCTION private.capture_payment_audit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS payment_audit_ragazzi ON public.ragazzi;
CREATE TRIGGER payment_audit_ragazzi
AFTER INSERT OR DELETE OR UPDATE ON public.ragazzi
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_ragazzi_anni ON public.ragazzi_anni;
CREATE TRIGGER payment_audit_ragazzi_anni
AFTER INSERT OR DELETE OR UPDATE ON public.ragazzi_anni
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_quote_mensili ON public.quote_mensili;
CREATE TRIGGER payment_audit_quote_mensili
AFTER INSERT OR DELETE OR UPDATE ON public.quote_mensili
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_partecipazioni_eventi ON public.partecipazioni_eventi;
CREATE TRIGGER payment_audit_partecipazioni_eventi
AFTER INSERT OR DELETE OR UPDATE ON public.partecipazioni_eventi
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_registro_spese ON public.registro_spese;
CREATE TRIGGER payment_audit_registro_spese
AFTER INSERT OR DELETE OR UPDATE ON public.registro_spese
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

COMMIT;
