import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getWorkingYear } from '@/lib/workingYear'
import Link from 'next/link'
import { ArchivioDocumentiClient } from './components/ArchivioDocumentiClient'
import { createClient } from '@/lib/supabase/server'
import { dateInWorkingYear } from '@/lib/utils/workingYear'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Archivio Documenti Digitali | ScoutMaster 3.0',
}

export default async function ArchivioDocumentiPage() {
  const supabase = await createClient()
  const { data: yearSetting } = await supabase.from('impostazioni').select('valore').eq('chiave', 'anno_scout_corrente').maybeSingle()
  const currentYear = await getWorkingYear(yearSetting?.valore)
  const ragazzi = await getAnnualBoys(currentYear, false)
  const { data: eventi } = await supabase.from('eventi').select('*').order('data_inizio', { ascending: false })
  const eventiCampo = (eventi || []).filter(event => ['CI', 'CE'].includes((event.tipo_evento || '').toUpperCase()) && dateInWorkingYear(event.data_inizio, currentYear))

  return <>
    <div className="mx-auto max-w-7xl pb-4"><Link href="/cassa/archivio" className="inline-flex rounded-md border bg-white px-4 py-2 text-sm font-medium">Vai all’archivio scontrini e file delle spese →</Link></div>
    <ArchivioDocumentiClient key={currentYear} currentYear={currentYear} initialRagazzi={ragazzi || []} initialEventi={eventiCampo} />
  </>
}
