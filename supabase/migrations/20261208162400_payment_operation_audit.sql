BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO service_role;

CREATE TABLE IF NOT EXISTS public.payment_operation_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  transaction_id bigint NOT NULL DEFAULT txid_current(),
  actor_id uuid,
  operation text NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE', 'SYNC')),
  outcome text NOT NULL DEFAULT 'SUCCESS' CHECK (outcome IN ('SUCCESS', 'FAILED')),
  error_message text,
  entity text NOT NULL,
  entity_id uuid,
  ragazzo_id uuid,
  evento_id uuid,
  before_state jsonb,
  after_state jsonb
);

ALTER TABLE public.payment_operation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payment_operation_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.payment_operation_audit TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.payment_operation_audit_id_seq TO service_role;

CREATE INDEX IF NOT EXISTS payment_operation_audit_created_at_idx
  ON public.payment_operation_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS payment_operation_audit_ragazzo_idx
  ON public.payment_operation_audit (ragazzo_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_operation_audit_transaction_idx
  ON public.payment_operation_audit (transaction_id);

CREATE OR REPLACE FUNCTION private.capture_payment_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_entity_id uuid;
  v_ragazzo_id uuid;
  v_evento_id uuid;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    v_entity_id := OLD.id;
    CASE TG_TABLE_NAME
      WHEN 'partecipazioni_eventi' THEN
        v_ragazzo_id := OLD.ragazzo_id;
        v_evento_id := OLD.evento_id;
        v_before := jsonb_build_object(
          'stato_presenza', OLD.stato_presenza,
          'riscosso', OLD.riscosso,
          'metodo_pagamento', OLD.metodo_pagamento,
          'quota_dovuta', OLD.quota_dovuta
        );
      WHEN 'quote_mensili' THEN
        v_ragazzo_id := OLD.ragazzo_id;
        v_before := jsonb_build_object(
          'anno_scout', OLD.anno_scout,
          'novembre', OLD.novembre,
          'dicembre', OLD.dicembre,
          'gennaio', OLD.gennaio,
          'febbraio', OLD.febbraio,
          'marzo', OLD.marzo,
          'aprile', OLD.aprile,
          'maggio', OLD.maggio,
          'giugno', OLD.giugno,
          'importo_mensile', OLD.importo_mensile,
          'data_contabile', OLD.data_contabile
        );
      WHEN 'registro_spese' THEN
        v_ragazzo_id := OLD.ragazzo_id;
        v_before := jsonb_build_object(
          'importo', OLD.importo,
          'metodo', OLD.metodo,
          'voce_spesa', OLD.voce_spesa,
          'tipo_movimento', OLD.tipo_movimento,
          'data', OLD.data,
          'momento_anno', OLD.momento_anno,
          'riferimento_quota', OLD.riferimento_quota,
          'quota_mensile_id', OLD.quota_mensile_id,
          'partecipazione_evento_id', OLD.partecipazione_evento_id,
          'riferimento_censimento_anno', OLD.riferimento_censimento_anno
        );
      WHEN 'ragazzi' THEN
        v_ragazzo_id := OLD.id;
        v_before := jsonb_build_object(
          'quota_censimento', OLD.quota_censimento,
          'importo_censimento', OLD.importo_censimento
        );
    END CASE;
  END IF;

  IF TG_OP <> 'DELETE' THEN
    v_entity_id := NEW.id;
    CASE TG_TABLE_NAME
      WHEN 'partecipazioni_eventi' THEN
        v_ragazzo_id := NEW.ragazzo_id;
        v_evento_id := NEW.evento_id;
        v_after := jsonb_build_object(
          'stato_presenza', NEW.stato_presenza,
          'riscosso', NEW.riscosso,
          'metodo_pagamento', NEW.metodo_pagamento,
          'quota_dovuta', NEW.quota_dovuta
        );
      WHEN 'quote_mensili' THEN
        v_ragazzo_id := NEW.ragazzo_id;
        v_after := jsonb_build_object(
          'anno_scout', NEW.anno_scout,
          'novembre', NEW.novembre,
          'dicembre', NEW.dicembre,
          'gennaio', NEW.gennaio,
          'febbraio', NEW.febbraio,
          'marzo', NEW.marzo,
          'aprile', NEW.aprile,
          'maggio', NEW.maggio,
          'giugno', NEW.giugno,
          'importo_mensile', NEW.importo_mensile,
          'data_contabile', NEW.data_contabile
        );
      WHEN 'registro_spese' THEN
        v_ragazzo_id := NEW.ragazzo_id;
        v_after := jsonb_build_object(
          'importo', NEW.importo,
          'metodo', NEW.metodo,
          'voce_spesa', NEW.voce_spesa,
          'tipo_movimento', NEW.tipo_movimento,
          'data', NEW.data,
          'momento_anno', NEW.momento_anno,
          'riferimento_quota', NEW.riferimento_quota,
          'quota_mensile_id', NEW.quota_mensile_id,
          'partecipazione_evento_id', NEW.partecipazione_evento_id,
          'riferimento_censimento_anno', NEW.riferimento_censimento_anno
        );
      WHEN 'ragazzi' THEN
        v_ragazzo_id := NEW.id;
        v_after := jsonb_build_object(
          'quota_censimento', NEW.quota_censimento,
          'importo_censimento', NEW.importo_censimento
        );
    END CASE;
  END IF;

  IF TG_OP = 'UPDATE' AND v_before IS NOT DISTINCT FROM v_after THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.payment_operation_audit (
    actor_id, operation, entity, entity_id, ragazzo_id, evento_id,
    before_state, after_state
  )
  VALUES (
    auth.uid(), TG_OP, TG_TABLE_NAME, v_entity_id, v_ragazzo_id, v_evento_id,
    v_before, v_after
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.capture_payment_audit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS payment_audit_participations ON public.partecipazioni_eventi;
CREATE TRIGGER payment_audit_participations
AFTER INSERT OR UPDATE OF stato_presenza, riscosso, metodo_pagamento, quota_dovuta, evento_id OR DELETE
ON public.partecipazioni_eventi
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_monthly_quotas ON public.quote_mensili;
CREATE TRIGGER payment_audit_monthly_quotas
AFTER INSERT OR UPDATE OF anno_scout, novembre, dicembre, gennaio, febbraio, marzo, aprile, maggio, giugno, importo_mensile, data_contabile OR DELETE
ON public.quote_mensili
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_cash_ledger ON public.registro_spese;
CREATE TRIGGER payment_audit_cash_ledger
AFTER INSERT OR UPDATE OF importo, metodo, voce_spesa, tipo_movimento, data, momento_anno, ragazzo_id, riferimento_quota, quota_mensile_id, partecipazione_evento_id, riferimento_censimento_anno OR DELETE
ON public.registro_spese
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

DROP TRIGGER IF EXISTS payment_audit_census ON public.ragazzi;
CREATE TRIGGER payment_audit_census
AFTER INSERT OR UPDATE OF quota_censimento, importo_censimento OR DELETE
ON public.ragazzi
FOR EACH ROW EXECUTE FUNCTION private.capture_payment_audit();

COMMIT;
