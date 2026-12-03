import { getUserRole } from '@/lib/security/auth'
import { getAppRole } from '@/lib/security/roles'
import { canManageSystem } from '@/lib/security/roles'
import { AppShell } from '@/components/layout/AppShell'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getWorkingYear } from '@/lib/workingYear'
import { getCurrentAnnoScout } from '@/lib/utils/payment'
import { validWorkingYear } from '@/lib/utils/workingYear'
import { createAdminClient } from '@/lib/supabase/admin'

type AuthClaims = {
  email?: string
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  // Middleware already verified the JWT with Supabase Auth. Re-verify its
  // signature locally here instead of making a second network request to Auth.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const user = claimsData?.claims as AuthClaims | undefined

  if (claimsError || !user || !getAppRole(user)) {
    redirect('/login')
  }

  const isRS = getAppRole(user) === 'rs'

  let selectedYear: string
  let availableYears: string[]
  if (isRS) {
    const { data: setting } = await createAdminClient().from('impostazioni').select('valore').eq('chiave', 'anno_scout_corrente').maybeSingle()
    selectedYear = validWorkingYear(setting?.valore) || getCurrentAnnoScout()
    availableYears = [selectedYear]
  } else {
    const [{ data: settings }, { data: oldestMovement }, { data: oldestQuote }, { data: oldestEvent }, { data: oldestRoster }] = await Promise.all([
      supabase.from('impostazioni').select('chiave,valore'),
      supabase.from('registro_spese').select('data').not('data', 'is', null).order('data').limit(1),
      supabase.from('quote_mensili').select('anno_scout').order('anno_scout').limit(1),
      supabase.from('eventi').select('data_inizio').not('data_inizio', 'is', null).order('data_inizio').limit(1),
      createAdminClient().from('ragazzi_anni').select('anno_scout').order('anno_scout').limit(1),
    ])
    selectedYear = await getWorkingYear(settings?.find(row => row.chiave === 'anno_scout_corrente')?.valore)
    const candidates = [getCurrentAnnoScout(), selectedYear, oldestQuote?.[0]?.anno_scout, oldestRoster?.[0]?.anno_scout]
    for (const date of [oldestMovement?.[0]?.data, oldestEvent?.[0]?.data_inizio]) {
      if (date) candidates.push(getCurrentAnnoScout(new Date(`${date}T12:00:00`)))
    }
    for (const setting of settings || []) candidates.push(setting.chiave.match(/\\d{4}[-/]\\d{4}$/)?.[0])
    const starts = candidates.map(value => validWorkingYear(value)).filter((value): value is string => !!value).map(value => Number(value.slice(0, 4)))
    const first = Math.min(...starts)
    const last = Math.max(...starts)
    availableYears = Array.from({ length: last - first + 1 }, (_, index) => `${last - index}-${last - index + 1}`)
  }

  return (
    <AppShell userName={typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim() ? user.user_metadata.name.trim() : typeof user.email === 'string' ? user.email.split('@')[0] : 'Utente'} isRS={isRS} canManageSettings={canManageSystem(getUserRole(user))} selectedYear={selectedYear} availableYears={availableYears}>
      {children}
    </AppShell>
  )
}
