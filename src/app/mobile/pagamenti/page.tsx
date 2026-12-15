import { redirect } from 'next/navigation'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { dateInWorkingYear } from '@/lib/utils/workingYear'
import { getWorkingYear } from '@/lib/workingYear'
import { createClient } from '@/lib/supabase/server'
import { getAppRole } from '@/lib/security/roles'
import { annoScoutVariants, getCurrentAnnoScout } from '@/lib/utils/payment'
import SaldaOraClient from '@/app/(dashboard)/salda-ora/components/SaldaOraClient'
import { getMonthlyQuotaAmount } from '@/lib/utils/monthlyQuota'

export const dynamic = 'force-dynamic'

export default async function MobilePagamentiPage() {
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const claims = claimsData?.claims as { email?: string; app_metadata?: Record<string, unknown> } | undefined
  const role = claims ? getAppRole(claims, process.env.ADMIN_EMAILS || '') : null

  if (claimsError || !claims || !role) redirect('/login')
  if (role === 'rs') redirect('/mobile')

  const defaultCurrentYear = getCurrentAnnoScout()
  const { data: impostazioni } = await supabase.from('impostazioni').select('*')
  const currentYear = await getWorkingYear(impostazioni?.find(item => item.chiave === 'anno_scout_corrente')?.valore || defaultCurrentYear)

  const [
    ragazzi,
    { data: eventi },
    { data: partecipazioni },
    { data: pattuglie },
  ] = await Promise.all([
    getAnnualBoys(currentYear, false),
    supabase.from('eventi').select('*').order('data_inizio', { ascending: false }),
    supabase.from('partecipazioni_eventi').select('*'),
    supabase.from('pattuglie').select('*'),
  ])

  const quotaCensimentoStandard = impostazioni?.find(item => item.chiave === 'quota_censimento_standard')?.valore || '45'
  const quotaCensimentoFratelli = impostazioni?.find(item => item.chiave === 'quota_censimento_fratelli')?.valore || '35'
  const quotaMensileStandard = String(getMonthlyQuotaAmount(new Map((impostazioni || []).map(item => [item.chiave, item.valore])), currentYear))

  const { data: quote } = await supabase
    .from('quote_mensili')
    .select('*')
    .in('anno_scout', annoScoutVariants(currentYear))

  return (
    <div className="w-full space-y-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Area mobile</p>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Pagamenti da saldare</h1>
        <p className="mt-1 text-xs text-slate-500">Anno scout {currentYear}</p>
      </div>
      <SaldaOraClient
        key={currentYear}
        initialRagazzi={ragazzi || []}
        eventi={(eventi || []).filter(event => dateInWorkingYear(event.data_inizio, currentYear))}
        partecipazioni={partecipazioni || []}
        quote={quote || []}
        pattuglie={pattuglie || []}
        quotaMensileStandard={quotaMensileStandard}
        quotaCensimentoStandard={quotaCensimentoStandard}
        quotaCensimentoFratelli={quotaCensimentoFratelli}
        currentYear={currentYear}
      />
    </div>
  )
}
