-- R/S accounts: independent BuonaCaccia identity and strict row-level isolation.
alter table public.candidature_buonacaccia
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

create unique index if not exists candidature_buonacaccia_user_event_uidx
  on public.candidature_buonacaccia (user_id, evento_id)
  where user_id is not null;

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
  and coalesce(stato_iscrizione, 'Iscritto') in ('Interessato', 'Iscritto', 'Rinunciato')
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
