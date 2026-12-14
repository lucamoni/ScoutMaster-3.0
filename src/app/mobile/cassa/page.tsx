import Link from 'next/link'
import { redirect } from 'next/navigation'
import { freshUser, listRequests, staffOptions } from '@/lib/reimbursements/server'
import { pendingByUser } from '@/lib/reimbursements/model'
import { requireApplicationUser, getUserRole } from '@/lib/security/auth'
import { canManageSystem, getAppRole } from '@/lib/security/roles'
import { getWorkingYear } from '@/lib/workingYear'
import { workingYearSettings } from '@/lib/utils/workingYear'
import { createClient } from '@/lib/supabase/server'
import { getCurrentAnnoScout } from '@/lib/utils/payment'
import { getAccountingPeriod } from '@/lib/utils/accounting'
import CassaClient from '@/app/(dashboard)/cassa/components/CassaClient'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { CENSUS_INCOME_SETTING } from '@/lib/utils/censusAccounting'

export const dynamic = 'force-dynamic'

const money = (amount: number) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(amount)

export default async function MobileCassaPage() {
  const user = await freshUser((await requireApplicationUser()).user)
  if (getAppRole(user, process.env.ADMIN_EMAILS || '') === 'rs') redirect('/mobile')
  const supabase = await createClient()

  const [{ data: impostazioni }, { data: categorie }] = await Promise.all([
    supabase.from('impostazioni').select('*'),
    supabase.from('categorie_spesa').select('*').order('nome', { ascending: true }),
  ])

  const settings = new Map((impostazioni || []).map(item => [item.chiave, item.valore]))
  const { currentYear, startDate, endDate, initialCash, initialBank } = getAccountingPeriod(
    workingYearSettings(settings, await getWorkingYear(settings.get('anno_scout_corrente'))),
    getCurrentAnnoScout(),
  )

  const { data: spese, error } = await supabase
    .from('registro_spese')
    .select('*')
    .gte('data', startDate)
    .lte('data', endDate)
    .order('data', { ascending: false })

  if (error) return <div role="alert">Errore nel caricamento della prima nota.</div>

  const [requests, reimbursementUsers] = await Promise.all([listRequests(user), staffOptions()])
  const pendingTotal = pendingByUser(requests).reduce((total, item) => total + item.amount, 0)
  const boys = (await getAnnualBoys(currentYear, true)).map(({ id, nome, cognome }) => ({ id, nome, cognome }))

  return (
    <div className="mx-auto w-full space-y-4">
      <header className="space-y-1">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Area mobile</p>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Cassa e scontrini</h1>
        <p className="text-xs text-slate-500">Prima nota anno scout {currentYear} · 1 ottobre – 30 settembre</p>
      </header>

      <Link href="/mobile/cassa/rimborsi" className="block rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">
        <strong>Spese anticipate da rimborsare: {money(pendingTotal)}</strong>
        <span className="mt-1 block text-xs">Apri richieste · Tutti gli anni · Escluse dai saldi fino alla conferma.</span>
      </Link>

      <CassaClient
        key={currentYear}
        userId={user.id}
        reimbursementUsers={reimbursementUsers}
        canManageSettings={canManageSystem(getUserRole(user))}
        includeCensus={settings.get(CENSUS_INCOME_SETTING) === 'true'}
        startDate={startDate}
        endDate={endDate}
        initialSpese={spese || []}
        boys={boys}
        initialCategorie={categorie || []}
        initialBalances={{ contanti: initialCash, banca: initialBank }}
      />
    </div>
  )
}
