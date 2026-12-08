-- Payment audit trail regression test. All test data and audit rows roll back.
BEGIN;
DO $test$
DECLARE
  boy_id uuid;
  event_id uuid;
  participation_id uuid;
  movement_id uuid;
  annual_year text := '2026-2027';
BEGIN
  INSERT INTO public.ragazzi (nome, cognome, attivo)
  VALUES ('Audit', 'PaymentTest', false) RETURNING id INTO boy_id;

  INSERT INTO public.ragazzi_anni (ragazzo_id, anno_scout, snapshot, attivo)
  VALUES (boy_id, annual_year, jsonb_build_object('id', boy_id, 'attivo', true, 'nome', 'Audit', 'cognome', 'PaymentTest', 'quota_censimento', false, 'importo_censimento', 45), true);
  UPDATE public.ragazzi_anni
  SET snapshot = jsonb_set(snapshot, '{quota_censimento}', 'true'::jsonb)
  WHERE ragazzo_id = boy_id AND anno_scout = annual_year;
  ASSERT EXISTS (
    SELECT 1 FROM public.payment_audit_logs
    WHERE source_table = 'ragazzi_anni' AND source_id = boy_id AND operation = 'UPDATE'
      AND paid_before IS FALSE AND paid_after IS TRUE
  ), 'Annual census payment transition was not logged';

  INSERT INTO public.eventi (nome_evento, tipo_evento, quota_standard, data_inizio, metodo_pagamento)
  VALUES ('Audit payment test', 'USCITA', 12, current_date, 'Contanti') RETURNING id INTO event_id;

  INSERT INTO public.partecipazioni_eventi (ragazzo_id, evento_id, stato_presenza, riscosso, metodo_pagamento)
  VALUES (boy_id, event_id, 'Presente', true, 'Bonifico') RETURNING id INTO participation_id;

  SELECT id INTO STRICT movement_id
  FROM public.registro_spese WHERE partecipazione_evento_id = participation_id;
  ASSERT EXISTS (
    SELECT 1 FROM public.payment_audit_logs
    WHERE source_table = 'partecipazioni_eventi' AND source_id = participation_id AND operation = 'INSERT'
      AND paid_after IS TRUE AND method_after = 'Bonifico'
  ), 'Participation payment transition was not logged';
  ASSERT EXISTS (
    SELECT 1 FROM public.payment_audit_logs
    WHERE source_table = 'registro_spese' AND source_id = movement_id AND operation = 'INSERT'
      AND amount_after = 12 AND method_after = 'Bonifico'
  ), 'Linked cash movement was not logged';

  UPDATE public.partecipazioni_eventi SET riscosso = false WHERE id = participation_id;
  ASSERT NOT EXISTS (SELECT 1 FROM public.registro_spese WHERE partecipazione_evento_id = participation_id),
    'Unpaying participation did not remove linked ledger movement';
  ASSERT EXISTS (
    SELECT 1 FROM public.payment_audit_logs
    WHERE source_table = 'partecipazioni_eventi' AND source_id = participation_id AND operation = 'UPDATE'
      AND paid_before IS TRUE AND paid_after IS FALSE
  ), 'Unpay transition was not logged';
  ASSERT EXISTS (
    SELECT 1 FROM public.payment_audit_logs
    WHERE source_table = 'registro_spese' AND source_id = movement_id AND operation = 'DELETE'
  ), 'Linked ledger deletion was not logged';
END;
$test$;
ROLLBACK;
