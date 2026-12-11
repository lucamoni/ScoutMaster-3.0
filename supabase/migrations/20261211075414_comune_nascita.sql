-- Add place of birth to the annual scout roster without rewriting existing snapshots.
BEGIN;
ALTER TABLE public.ragazzi ADD COLUMN IF NOT EXISTS comune_nascita text;
CREATE OR REPLACE FUNCTION public.write_annual_boy(p_year text, p_id uuid, p_changes jsonb,
  p_census_method text DEFAULT NULL, p_census_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $function$
DECLARE
  target_year text := pg_catalog.replace(pg_catalog.btrim(p_year), '/', '-');
  boy_id uuid := p_id;
  old_snapshot jsonb;
  next_snapshot jsonb;
  base public.ragazzi;
  field text;
  flag_fields text[] := ARRAY['attivo','quota_censimento','ricevuta_censimento','foglio_privacy_firmato','partecipazione_ci','scheda_medica_ci','partecipazione_ce','scheda_medica_ce'];
  allowed_fields text[] := ARRAY['nome','cognome','codice_fiscale','codice_censimento','data_nascita','comune_nascita','residenza','sesso','pattuglia','telefono_ragazzo','genitore_1_nome','genitore_1_telefono','genitore_1_email','genitore_1_codice_fiscale','genitore_2_nome','genitore_2_telefono','genitore_2_email','genitore_2_codice_fiscale','note_sanitarie','attivo','foglio_privacy_firmato','partecipazione_ci','scheda_medica_ci','partecipazione_ce','scheda_medica_ce','quota_censimento','ricevuta_censimento','importo_censimento','stati_documenti'];
  start_date date;
  end_date date;
  existing public.registro_spese;
  movement_count integer;
  paid boolean;
  census_amount numeric;
  census_method text;
  census_date date;
  changes_payment boolean;
BEGIN
  -- Share the issuance lock so a receipt cannot be certified between the
  -- protection check and its census movement change.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('scoutmaster-receipts', 0));
  PERFORM public.ensure_roster_year(target_year);
  IF p_changes IS NULL OR pg_catalog.jsonb_typeof(p_changes) <> 'object' OR p_changes = '{}'::jsonb THEN
    RAISE EXCEPTION 'Modifiche anagrafica non valide';
  END IF;
  FOR field IN SELECT pg_catalog.jsonb_object_keys(p_changes) LOOP
    IF NOT field = ANY(allowed_fields) THEN RAISE EXCEPTION 'Campo anagrafica non consentito: %', field; END IF;
    IF p_changes -> field = 'null'::jsonb THEN
      IF field = 'attivo' THEN RAISE EXCEPTION 'Stato attivo non valido'; END IF;
      CONTINUE;
    END IF;
    IF field = ANY(flag_fields) AND pg_catalog.jsonb_typeof(p_changes -> field) <> 'boolean' THEN
      RAISE EXCEPTION 'Stato anagrafica non valido: %', field;
    ELSIF field = 'importo_censimento' THEN
      IF pg_catalog.jsonb_typeof(p_changes -> field) <> 'number' OR (p_changes ->> field)::numeric < 0
        OR (p_changes ->> field)::numeric >= 'Infinity'::numeric THEN RAISE EXCEPTION 'Importo censimento non valido'; END IF;
    ELSIF field = 'stati_documenti' THEN
      IF pg_catalog.jsonb_typeof(p_changes -> field) <> 'object' THEN RAISE EXCEPTION 'Stati documenti non validi'; END IF;
    ELSIF NOT field = ANY(flag_fields) THEN
      IF pg_catalog.jsonb_typeof(p_changes -> field) <> 'string' OR pg_catalog.length(p_changes ->> field) > 5000 THEN
        RAISE EXCEPTION 'Campo anagrafica non valido: %', field;
      END IF;
      IF field LIKE '%codice_fiscale' AND p_changes ->> field !~ '^[A-Z0-9]{16}$|^[0-9]{11}$' THEN RAISE EXCEPTION 'Codice fiscale non valido'; END IF;
      IF field LIKE '%_email' AND p_changes ->> field !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Email non valida'; END IF;
      IF field = 'data_nascita' THEN
        IF p_changes ->> field !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Data nascita non valida'; END IF;
        PERFORM (p_changes ->> field)::date;
      END IF;
    END IF;
  END LOOP;
  IF p_census_method IS NOT NULL AND p_census_method NOT IN ('Contanti','Bonifico','Carta') THEN RAISE EXCEPTION 'Metodo censimento non valido'; END IF;
  start_date := pg_catalog.make_date(pg_catalog.split_part(target_year, '-', 1)::integer, 10, 1);
  end_date := pg_catalog.make_date(pg_catalog.split_part(target_year, '-', 2)::integer, 9, 30);
  IF p_census_date IS NOT NULL AND p_census_date NOT BETWEEN start_date AND end_date THEN RAISE EXCEPTION 'Data censimento fuori anno'; END IF;

  IF boy_id IS NOT NULL THEN
    SELECT snapshot INTO old_snapshot FROM public.ragazzi_anni WHERE ragazzo_id = boy_id AND anno_scout = target_year FOR UPDATE;
    IF old_snapshot IS NULL THEN
      IF NOT EXISTS(SELECT 1 FROM public.ragazzi WHERE id = boy_id) OR NOT (p_changes ? 'nome' AND p_changes ? 'cognome') THEN
        RAISE EXCEPTION 'Ragazzo non presente nell’anno selezionato';
      END IF;
      -- An explicit import may enrol a known identity in an older year. Start
      -- from supplied source data only, never copy its future-year snapshot.
      SELECT * INTO base FROM pg_catalog.jsonb_populate_record(NULL::public.ragazzi, p_changes);
      old_snapshot := pg_catalog.to_jsonb(base) || pg_catalog.jsonb_build_object('id', boy_id, 'attivo', true);
    END IF;
  ELSE
    IF pg_catalog.btrim(COALESCE(p_changes ->> 'nome', '')) = '' OR pg_catalog.btrim(COALESCE(p_changes ->> 'cognome', '')) = '' THEN
      RAISE EXCEPTION 'Nome e cognome obbligatori';
    END IF;
    IF NULLIF(p_changes ->> 'codice_fiscale','') IS NOT NULL AND EXISTS(SELECT 1 FROM public.ragazzi WHERE pg_catalog.upper(codice_fiscale) = p_changes ->> 'codice_fiscale') THEN
      RAISE EXCEPTION 'Codice fiscale già presente: utilizza il ragazzo esistente';
    END IF;
    INSERT INTO public.ragazzi (nome, cognome, codice_fiscale, codice_censimento, data_nascita, comune_nascita, sesso, attivo, quota_censimento, ricevuta_censimento)
    VALUES (p_changes ->> 'nome', p_changes ->> 'cognome', p_changes ->> 'codice_fiscale', p_changes ->> 'codice_censimento',
      (p_changes ->> 'data_nascita')::date, p_changes ->> 'comune_nascita', p_changes ->> 'sesso', false, false, false)
    RETURNING * INTO base;
    boy_id := base.id;
    old_snapshot := pg_catalog.to_jsonb(base) || pg_catalog.jsonb_build_object('attivo', true);
  END IF;
  next_snapshot := old_snapshot || p_changes || pg_catalog.jsonb_build_object('id', boy_id);
  IF NULLIF(next_snapshot ->> 'codice_fiscale', '') IS NOT NULL AND EXISTS(
    SELECT 1 FROM public.ragazzi_anni WHERE ragazzo_id <> boy_id AND pg_catalog.upper(snapshot ->> 'codice_fiscale') = pg_catalog.upper(next_snapshot ->> 'codice_fiscale')
  ) THEN RAISE EXCEPTION 'Codice fiscale già associato a un altro ragazzo'; END IF;
  IF pg_catalog.btrim(COALESCE(next_snapshot ->> 'nome','')) = '' OR pg_catalog.btrim(COALESCE(next_snapshot ->> 'cognome','')) = '' THEN RAISE EXCEPTION 'Nome e cognome obbligatori'; END IF;
  INSERT INTO public.ragazzi_anni (ragazzo_id, anno_scout, snapshot, attivo)
  VALUES (boy_id, target_year, next_snapshot, COALESCE((next_snapshot ->> 'attivo')::boolean, true))
  ON CONFLICT (ragazzo_id, anno_scout) DO UPDATE SET snapshot = EXCLUDED.snapshot, attivo = EXCLUDED.attivo, updated_at = pg_catalog.now();

  changes_payment := p_changes ? 'quota_censimento' OR p_changes ? 'importo_censimento' OR p_census_method IS NOT NULL OR p_census_date IS NOT NULL;
  IF changes_payment THEN
    SELECT pg_catalog.count(*) INTO movement_count FROM public.registro_spese WHERE ragazzo_id = boy_id AND riferimento_censimento_anno = target_year;
    IF movement_count > 1 THEN RAISE EXCEPTION 'Più movimenti censimento: verifica la cassa prima di modificare'; END IF;
    SELECT * INTO existing FROM public.registro_spese WHERE ragazzo_id = boy_id AND riferimento_censimento_anno = target_year FOR UPDATE;
    paid := COALESCE((next_snapshot ->> 'quota_censimento')::boolean, false);
    census_amount := COALESCE((next_snapshot ->> 'importo_censimento')::numeric,
      (SELECT CASE WHEN pg_catalog.btrim(valore) ~ '^[0-9]+([.,][0-9]+)?$' THEN pg_catalog.replace(valore, ',', '.')::numeric END FROM public.impostazioni WHERE chiave = 'quota_censimento_standard_' || target_year),
      (SELECT CASE WHEN pg_catalog.btrim(valore) ~ '^[0-9]+([.,][0-9]+)?$' THEN pg_catalog.replace(valore, ',', '.')::numeric END FROM public.impostazioni WHERE chiave = 'quota_censimento_standard'), 45);
    census_method := COALESCE(p_census_method, existing.metodo, 'Contanti');
    census_date := COALESCE(p_census_date, existing.data::date, CASE WHEN current_date BETWEEN start_date AND end_date THEN current_date ELSE end_date END);
    IF existing.id IS NOT NULL AND (NOT paid OR existing.importo IS DISTINCT FROM census_amount OR existing.metodo IS DISTINCT FROM census_method OR existing.data::date IS DISTINCT FROM census_date) THEN
      IF EXISTS(SELECT 1 FROM public.ricevute_movimenti WHERE movimento_id = existing.id)
        OR (NOT paid AND (existing.foto_scontrino_url IS NOT NULL OR EXISTS(SELECT 1 FROM public.prove_bonifico WHERE movimento_id = existing.id))) THEN
        RAISE EXCEPTION 'Movimento censimento con documento collegato: gestiscilo dalla cassa prima di modificarlo';
      END IF;
    END IF;
    IF paid THEN
      IF existing.id IS NULL THEN
        INSERT INTO public.registro_spese (importo, metodo, voce_spesa, tipo_movimento, data, ragazzo_id, riferimento_censimento_anno, momento_anno, note)
        VALUES (census_amount, census_method, 'Quota Censimento', 'ENTRATA', census_date, boy_id, target_year, 'ANNO', 'Censimento ' || target_year);
      ELSIF existing.importo IS DISTINCT FROM census_amount OR existing.metodo IS DISTINCT FROM census_method OR existing.data::date IS DISTINCT FROM census_date THEN
        UPDATE public.registro_spese SET importo = census_amount, metodo = census_method, data = census_date WHERE id = existing.id;
      END IF;
    ELSIF existing.id IS NOT NULL THEN
      DELETE FROM public.registro_spese WHERE id = existing.id;
    END IF;
  END IF;
  RETURN next_snapshot;
END;
$function$;
UPDATE public.ragazzi_anni
SET snapshot = snapshot || '{"comune_nascita": null}'::jsonb
WHERE NOT (snapshot ? 'comune_nascita');
COMMIT;
