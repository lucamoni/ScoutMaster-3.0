import Link from 'next/link'
import { requireMobileStaff } from '../requireMobileStaff'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getWorkingYear } from '@/lib/workingYear'
import { createClient } from '@/lib/supabase/server'
import { dateInWorkingYear } from '@/lib/utils/workingYear'
import { ArchivioDocumentiClient } from '@/app/(dashboard)/archivio-documenti/components/ArchivioDocumentiClient'

export const dynamic = 'force-dynamic'

export default async function MobileArchivioDocumentiPage() {
  await requireMobileStaff()
  const supabase = await createClient()
  const { data: yearSetting } = await supabase
    .from('impostazioni')
    .select('valore')
    .eq('chiave', 'anno_scout_corrente')
    .maybeSingle()

  const currentYear = await getWorkingYear(yearSetting?.valore)
  const [ragazzi, { data: eventi }] = await Promise.all([
    getAnnualBoys(currentYear, false),
    supabase.from('eventi').select('*').order('data_inizio', { ascending: false }),
  ])

  const eventiCampo = (eventi || []).filter(event =>
    ['CI', 'CE'].includes((event.tipo_evento || '').toUpperCase()) &&
    dateInWorkingYear(event.data_inizio, currentYear)
  )

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Documenti · Anno scout {currentYear}</p>
        <h1 className="mt-1 text-xl font-extrabold text-slate-900">Archivio documenti</h1>
        <p className="mt-1 text-sm text-slate-600">Documenti personali, autorizzazioni e ricevute dei campi.</p>
        <Link
          href="/mobile/cassa/archivio"
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-[#002B49]"
        >
          Apri archivio scontrini e file delle spese
        </Link>
      </section>
      <ArchivioDocumentiClient
        key={currentYear}
        currentYear={currentYear}
        initialRagazzi={ragazzi || []}
        initialEventi={eventiCampo}
      />
    </div>
  )
}
