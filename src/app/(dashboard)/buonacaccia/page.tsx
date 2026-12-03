import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getWorkingYear } from '@/lib/workingYear'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { BuonacacciaClient } from './components/BuonacacciaClient'
import BuonacacciaRSClient from './components/BuonacacciaRSClient'

export default async function BuonacacciaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user?.app_metadata?.role === 'rs') {
    const [events, own] = await Promise.all([
      (supabase.from('eventi_buonacaccia' as any) as any).select('*').in('branca', ['R/S', 'RS']).order('data_inizio', { ascending: true }),
      (supabase.from('candidature_buonacaccia' as any) as any).select('*').eq('user_id', user.id),
    ])
    return <div className="w-full max-w-7xl mx-auto space-y-4"><BuonacacciaRSClient eventi={events.data || []} candidature={own.data || []} /></div>
  }
  const { data: yearSetting } = await supabase.from('impostazioni').select('valore').eq('chiave', 'anno_scout_corrente').maybeSingle()
  const currentYear = await getWorkingYear(yearSetting?.valore)

  const [eventiRes, candRes, ragazziRes] = await Promise.all([
    supabase.from('eventi_buonacaccia' as any).select('*').order('data_inizio', { ascending: true }),
    supabase.from('candidature_buonacaccia' as any).select('*'),
    getAnnualBoys(currentYear, false).then(data => ({ data }))
  ])

  const ragazziMap = new Map((ragazziRes.data || []).map((r: any) => [r.id, r]))
  const rsUserNames = new Map<string, string>()
  const rsUserIds = [...new Set((candRes.data || []).map((c: any) => c.user_id).filter((id: unknown): id is string => typeof id === 'string'))]
  if (rsUserIds.length) {
    const admin = createAdminClient()
    await Promise.all(rsUserIds.map(async id => {
      const { data } = await admin.auth.admin.getUserById(id)
      if (data.user) rsUserNames.set(id, typeof data.user.user_metadata?.name === 'string' ? data.user.user_metadata.name : data.user.email || 'Account R/S')
    }))
  }

  const mappedCandidature = (candRes.data || []).map((c: any) => {
    const rag = ragazziMap.get(c.ragazzo_id)
    return {
      ...c,
      user_name: c.user_id ? rsUserNames.get(c.user_id) || 'Account R/S' : null,
      ragazzi: rag ? {
        nome: rag.nome,
        cognome: rag.cognome,
        telefono_ragazzo: rag.telefono_ragazzo,
        genitore_1_telefono: rag.genitore_1_telefono,
        genitore_2_telefono: rag.genitore_2_telefono
      } : null
    }
  })

  return (
    <div className="w-full max-w-7xl mx-auto space-y-4">
      <BuonacacciaClient
        key={currentYear}
        initialEventi={(eventiRes.data as any) || []}
        initialCandidature={mappedCandidature}
        ragazzi={(ragazziRes.data as any) || []}
      />
    </div>
  )
}
