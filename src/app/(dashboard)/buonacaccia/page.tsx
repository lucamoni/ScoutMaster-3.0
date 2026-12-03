import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getWorkingYear } from '@/lib/workingYear'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchBuonaCacciaHtml } from '@/lib/security/safeFetch'
import { BUONACACCIA_ORIGIN, parseEventCatalog } from '@/lib/buonacaccia'
import { BuonacacciaClient } from './components/BuonacacciaClient'
import BuonacacciaRSClient from './components/BuonacacciaRSClient'

export default async function BuonacacciaPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user?.app_metadata?.role === 'rs') {
    // Keep the R/S catalogue synchronized with the public AGESCI feed.
    // Stable IDs derived from the official event ID keep applications linked across refreshes.
    try {
      const html = await fetchBuonaCacciaHtml(`${BUONACACCIA_ORIGIN}/Events.aspx?RID=&CID=3000000`)
      const catalog = parseEventCatalog(html)
      if (catalog.length > 0) {
        const rows = catalog.map(event => {
          const externalId = event.id.replace(/\D/g, '')
          const stableId = `00000000-0000-4000-8000-${externalId.padStart(12, '0').slice(-12)}`
          const title = event.titolo.trim()
          const category = /^ROSS\b/i.test(title) ? 'ROSS'
            : /^Partenti\b/i.test(title) ? 'Partenti'
            : /^EPPPI\b/i.test(title) ? 'EPPPI'
            : /^Altro R\/S\b/i.test(title) ? 'Altro R/S'
            : /^MF-.*R\/S/i.test(title) ? 'Formazione R/S'
            : event.categoria || 'Altro R/S'
          return {
            id: stableId,
            titolo: title,
            categoria: category,
            branca: 'R/S',
            regione: event.regione || null,
            luogo: event.luogo || null,
            data_inizio: event.data_inizio,
            data_fine: event.data_fine,
            url_evento: `${BUONACACCIA_ORIGIN}/Event.aspx?e=${encodeURIComponent(event.id)}`,
            costo_evento: event.costo,
          }
        })
        const admin = createAdminClient()
        const { error } = await (admin.from('eventi_buonacaccia' as any) as any).upsert(rows, { onConflict: 'id' })
        if (error) console.error('Sincronizzazione automatica catalogo R/S non riuscita:', error)
      } else {
        console.warn('Catalogo AGESCI R/S raggiungibile ma senza eventi interpretabili')
      }
    } catch (error) {
      // Existing cached events remain available if the official portal is temporarily unreachable.
      console.warn('Sincronizzazione catalogo AGESCI R/S non disponibile:', error)
    }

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
