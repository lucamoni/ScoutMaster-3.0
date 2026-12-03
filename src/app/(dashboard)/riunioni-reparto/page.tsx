import { getCurrentAnnoScout } from '@/lib/utils/payment'
import { validWorkingYear } from '@/lib/utils/workingYear'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import PresenzeRiunioniClient from './PresenzeRiunioniClient'

export default async function PresenzeRiunioniPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const isRS = user?.app_metadata?.role === 'rs'
  const { data: setting } = await createAdminClient().from('impostazioni').select('valore').eq('chiave', 'anno_scout_corrente').maybeSingle()
  const year = validWorkingYear(setting?.valore) || getCurrentAnnoScout()
  return <PresenzeRiunioniClient year={year} isRS={isRS} />
}