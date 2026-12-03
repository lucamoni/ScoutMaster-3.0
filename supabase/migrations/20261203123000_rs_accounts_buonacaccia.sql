-- R/S accounts: independent BuonaCaccia identity and strict row-level isolation.
alter table public.candidature_buonacaccia
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

create unique index if not exists candidature_buonacaccia_user_event_uidx
  on public.candidature_buonacaccia (user_id, evento_id)
  where user_id is not null;

-- ROSS events belong to the Rover/Scolte branch, not CAPI.
update public.eventi_buonacaccia
set branca = 'R/S', categoria = case when coalesce(categoria, '') in ('', 'Specialita', 'Competenza', 'CFT') then 'ROSS' else categoria end
where upper(titolo) like '%ROSS%';

drop policy if exists "Accesso candidature_buonacaccia staff" on public.candidature_buonacaccia;
drop policy if exists "Authenticated access on candidature_buonacaccia" on public.candidature_buonacaccia;
drop policy if exists "Accesso eventi_buonacaccia staff" on public.eventi_buonacaccia;
drop policy if exists "Authenticated access on eventi_buonacaccia" on public.eventi_buonacaccia;

-- Existing staff experience remains unrestricted for authenticated non-R/S roles.
create policy "BuonaCaccia staff full access"
on public.eventi_buonacaccia for all to authenticated
using (
  coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('admin', 'capo_unita', 'aiuto_capo_unita', 'capo', 'tesoriere', 'tesoriere_unita')
)
with check (
  coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('admin', 'capo_unita', 'aiuto_capo_unita', 'capo', 'tesoriere', 'tesoriere_unita')
);

-- R/S accounts can only discover events explicitly assigned to the R/S branch.
create policy "BuonaCaccia R/S events read"
on public.eventi_buonacaccia for select to authenticated
using (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and upper(trim(branca)) in ('R/S', 'RS')
);

create policy "BuonaCaccia staff candidature full access"
on public.candidature_buonacaccia for all to authenticated
using (
  coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('admin', 'capo_unita', 'aiuto_capo_unita', 'capo', 'tesoriere', 'tesoriere_unita')
)
with check (
  coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and coalesce(auth.jwt()->'app_metadata'->>'role', '') in ('admin', 'capo_unita', 'aiuto_capo_unita', 'capo', 'tesoriere', 'tesoriere_unita')
);

create policy "BuonaCaccia R/S own candidature read"
on public.candidature_buonacaccia for select to authenticated
using (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and user_id = (select auth.uid())
);

create policy "BuonaCaccia R/S own candidature insert"
on public.candidature_buonacaccia for insert to authenticated
with check (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and user_id = (select auth.uid())
  and ragazzo_id is null
  and exists (
    select 1 from public.eventi_buonacaccia e
    where e.id = evento_id and upper(trim(e.branca)) in ('R/S', 'RS')
  )
  and coalesce(stato_iscrizione, 'Iscritto') in ('Interessato', 'Iscritto', 'Rinunciato')
  and coalesce(quota_pagata, false) = false
  and metodo_pagamento is null
);

create policy "BuonaCaccia R/S own candidature update"
on public.candidature_buonacaccia for update to authenticated
using (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and user_id = (select auth.uid())
)
with check (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and user_id = (select auth.uid())
  and ragazzo_id is null
  and exists (
    select 1 from public.eventi_buonacaccia e
    where e.id = evento_id and upper(trim(e.branca)) in ('R/S', 'RS')
  )
  and coalesce(stato_iscrizione, 'Interessato') in ('Interessato', 'Rinunciato')
  and coalesce(quota_pagata, false) = false
  and metodo_pagamento is null
);

create policy "BuonaCaccia R/S own candidature delete"
on public.candidature_buonacaccia for delete to authenticated
using (
  auth.jwt()->'app_metadata'->>'role' = 'rs'
  and coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
  and user_id = (select auth.uid())
);


-- R/S must not inherit the legacy "all authenticated users" access policies.
-- Server routes continue to use the service-role client after checking ownership.
create or replace function public.is_scout_staff()
returns boolean
language sql
stable
as $$
  select
    coalesce(auth.jwt()->'app_metadata'->>'disabled', 'false') <> 'true'
    and coalesce(auth.jwt()->'app_metadata'->>'role', '') in (
      'admin', 'capo_unita', 'aiuto_capo_unita', 'capo', 'tesoriere', 'tesoriere_unita'
    );
$$;
grant execute on function public.is_scout_staff() to authenticated;

drop policy if exists "Accesso completo categorie_documenti per autenticati" on public.categorie_documenti;
create policy "Staff full access categorie_documenti" on public.categorie_documenti
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on categorie_spesa" on public.categorie_spesa;
create policy "Staff full access categorie_spesa" on public.categorie_spesa
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Aggiornamento documenti ristretto" on public.documenti;
drop policy if exists "Eliminazione documenti ristretta" on public.documenti;
drop policy if exists "Inserimento documenti ristretto" on public.documenti;
drop policy if exists "Lettura documenti ristretta" on public.documenti;
create policy "Staff full access documenti" on public.documenti
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on eventi" on public.eventi;
drop policy if exists "Staff Access" on public.eventi;
create policy "Staff full access eventi" on public.eventi
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on impostazioni" on public.impostazioni;
drop policy if exists "Enable all access for authenticated users on impostazioni" on public.impostazioni;
create policy "Staff full access impostazioni" on public.impostazioni
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Staff pieno accesso ai link" on public.link_utili;
create policy "Staff full access link_utili" on public.link_utili
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Staff pieno accesso ai modelli" on public.modelli_documenti;
create policy "Staff full access modelli_documenti" on public.modelli_documenti
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on partecipazioni_eventi" on public.partecipazioni_eventi;
drop policy if exists "Staff Access" on public.partecipazioni_eventi;
create policy "Staff full access partecipazioni_eventi" on public.partecipazioni_eventi
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on pattuglie" on public.pattuglie;
create policy "Staff full access pattuglie" on public.pattuglie
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on quote_mensili" on public.quote_mensili;
drop policy if exists "Staff Access" on public.quote_mensili;
create policy "Staff full access quote_mensili" on public.quote_mensili
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on ragazzi" on public.ragazzi;
drop policy if exists "Staff Access" on public.ragazzi;
create policy "Staff full access ragazzi" on public.ragazzi
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

drop policy if exists "Authenticated access on registro_spese" on public.registro_spese;
drop policy if exists "Staff Access" on public.registro_spese;
create policy "Staff full access registro_spese" on public.registro_spese
  for all to authenticated using (public.is_scout_staff()) with check (public.is_scout_staff());

-- Remove every legacy authenticated-user policy for private file buckets.
-- This legacy anon ALL policy accidentally allowed access to every bucket except scontrini.
drop policy if exists "Block anonymous receipt access" on storage.objects;
drop policy if exists "Authenticated receipt access" on storage.objects;
drop policy if exists "Accesso in lettura scontrini per staff" on storage.objects;
drop policy if exists "Caricamento scontrini per staff" on storage.objects;
drop policy if exists "Eliminazione scontrini per staff" on storage.objects;
drop policy if exists "Modifica scontrini per staff" on storage.objects;

drop policy if exists "Delete storage documenti ristretto" on storage.objects;
drop policy if exists "Download storage documenti ristretto" on storage.objects;
drop policy if exists "Update storage documenti ristretto" on storage.objects;
drop policy if exists "Upload storage documenti ristretto" on storage.objects;

drop policy if exists "Gestione modelli riservata a staff (DELETE)" on storage.objects;
drop policy if exists "Gestione modelli riservata a staff (INSERT)" on storage.objects;
drop policy if exists "Gestione modelli riservata a staff (UPDATE)" on storage.objects;
drop policy if exists "Lettura pubblica modelli" on storage.objects;

create policy "Staff receipt access"
on storage.objects for all to authenticated
using (bucket_id = 'scontrini' and public.is_scout_staff())
with check (bucket_id = 'scontrini' and public.is_scout_staff());

create policy "Staff document storage access"
on storage.objects for all to authenticated
using (bucket_id = 'documenti' and public.is_scout_staff())
with check (bucket_id = 'documenti' and public.is_scout_staff());

create policy "Staff template storage management"
on storage.objects for all to authenticated
using (bucket_id = 'modelli_documenti' and public.is_scout_staff())
with check (bucket_id = 'modelli_documenti' and public.is_scout_staff());
