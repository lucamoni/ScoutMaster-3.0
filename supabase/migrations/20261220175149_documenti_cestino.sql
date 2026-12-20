-- Soft-delete annual documents: files stay recoverable until the admin empties the trash.
ALTER TABLE public.documenti_annuali
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS documenti_annuali_trash_idx
  ON public.documenti_annuali (deleted_at)
  WHERE deleted_at IS NOT NULL;
