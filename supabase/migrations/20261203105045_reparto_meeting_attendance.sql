BEGIN;
CREATE TABLE public.riunioni_reparto (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 anno_scout text NOT NULL CHECK (anno_scout ~ '^[0-9]{4}-[0-9]{4}$' AND split_part(anno_scout, '-', 2)::integer = split_part(anno_scout, '-', 1)::integer + 1),
 data date NOT NULL,
 titolo text NOT NULL CHECK (length(btrim(titolo)) BETWEEN 1 AND 160),
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 4000),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (data >= make_date(split_part(anno_scout, '-', 1)::integer, 10, 1) AND data <= make_date(split_part(anno_scout, '-', 2)::integer, 9, 30))
);
CREATE TABLE public.presenze_riunioni (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 riunione_id uuid NOT NULL REFERENCES public.riunioni_reparto(id) ON DELETE CASCADE,
 ragazzo_id uuid NOT NULL REFERENCES public.ragazzi(id) ON DELETE RESTRICT,
 nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 100),
 cognome text NOT NULL CHECK (length(btrim(cognome)) BETWEEN 1 AND 100),
 squadriglia text NOT NULL DEFAULT '',
 presente boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (riunione_id, ragazzo_id)
);
CREATE INDEX riunioni_reparto_anno_data ON public.riunioni_reparto(anno_scout, data DESC);
CREATE INDEX presenze_riunioni_ragazzo ON public.presenze_riunioni(ragazzo_id, riunione_id);
CREATE INDEX presenze_riunioni_riunione ON public.presenze_riunioni(riunione_id);
ALTER TABLE public.riunioni_reparto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenze_riunioni ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.riunioni_reparto, public.presenze_riunioni FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.riunioni_reparto, public.presenze_riunioni TO service_role;
COMMIT;