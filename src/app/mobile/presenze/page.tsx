import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAppRole } from '@/lib/security/roles'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getWorkingYear } from '@/lib/workingYear'
import { dateInWorkingYear } from '@/lib/utils/workingYear'
import UsciteClient from '@/app/(dashboard)/uscite/components/UsciteClient'

export const dynamic = 'force-dynamic'

export default async function MobilePresenzePage() {
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const claims = claimsData?.claims as { email?: string; app_metadata?: Record<string, unknown> } | undefined
  const role = claims ? getAppRole(claims, process.env.ADMIN_EMAILS || '') : null

  if (claimsError || !claims || !role) redirect('/login')
  if (role === 'rs') redirect('/mobile')

  const [
    { data: eventi },
    { data: partecipazioni },
    { data: settings },
  ] = await Promise.all([
    supabase.from('eventi').select('*').order('data_inizio', { ascending: false }),
    supabase.from('partecipazioni_eventi').select('*'),
    supabase.from('impostazioni').select('valore').eq('chiave', 'anno_scout_corrente').maybeSingle(),
  ])

  const currentYear = await getWorkingYear(settings?.valore)
  const ragazzi = await getAnnualBoys(currentYear, false)

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Area mobile</p>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Presenze e uscite</h1>
          <p className="mt-1 text-xs text-slate-500">Anno scout {currentYear}</p>
        </div>
      </div>
      <UsciteClient
        key={currentYear}
        currentYear={currentYear}
        initialEventi={(eventi || []).filter(event => dateInWorkingYear(event.data_inizio, currentYear))}
        ragazzi={ragazzi || []}
        initialPartecipazioni={partecipazioni || []}
      />
    </div>
  )
}
