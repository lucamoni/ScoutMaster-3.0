import { authorizationErrorResponse, requireAuthenticatedUser } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
const KEY = 'categorie_documenti_privacy'
const defaults = [
  { key: 'foglio_privacy_firmato', label: 'Modulo Privacy AGESCI', system: true, active: true },
  { key: 'partecipazione_ci', label: 'Autorizzazione Campo Invernale', system: true, active: true },
  { key: 'scheda_medica_ci', label: 'Scheda Medica Campo Invernale', system: true, active: true },
  { key: 'partecipazione_ce', label: 'Autorizzazione Campo Estivo', system: true, active: true },
  { key: 'scheda_medica_ce', label: 'Scheda Medica Campo Estivo', system: true, active: true },
  { key: 'ricevuta_censimento', label: 'Ricevuta Censimento', system: true, active: true },
  { key: 'ricevuta_pagamento_ci', label: 'Ricevuta Campo Invernale', system: true, active: true },
  { key: 'ricevuta_pagamento_ce', label: 'Ricevuta Campo Estivo', system: true, active: true },
]
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const fail = (error: unknown) => authorizationErrorResponse(error) || reply({ error: error instanceof Error ? error.message : 'Impossibile gestire le categorie' }, 400)

function normalize(value: unknown) {
  let parsed = value
  if (typeof value === 'string') { try { parsed = JSON.parse(value) } catch { parsed = [] } }
  const saved = Array.isArray(parsed) ? parsed : []
  const byKey = new Map(saved.filter((item: any) => item && typeof item.key === 'string').map((item: any) => [item.key, item]))
  const system = defaults.map(item => {
    const stored: any = byKey.get(item.key)
    return { ...item, label: typeof stored?.label === 'string' && stored.label.trim() ? stored.label.trim().slice(0, 80) : item.label, active: stored?.active !== false, deleted: stored?.deleted === true, gestisciScadenza: stored?.gestisciScadenza === true, gestisciValidita: stored?.gestisciValidita === true }
  })
  const custom = saved.filter((item: any) => item && typeof item.key === 'string' && typeof item.label === 'string' && !defaults.some(d => d.key === item.key) && /^[a-z0-9_]{3,60}$/.test(item.key) && item.label.trim().length > 0 && item.label.length <= 80)
    .map((item: any) => ({ key: item.key, label: item.label.trim(), system: false, active: item.active !== false, deleted: item.deleted === true, gestisciScadenza: item.gestisciScadenza === true, gestisciValidita: item.gestisciValidita === true }))
  const all = [...system, ...custom]
  const order = new Map(saved.map((item: any, index: number) => [item?.key, index]))
  return all.sort((a, b) => (order.get(a.key) ?? (defaults.findIndex(d => d.key === a.key) + saved.length)) - (order.get(b.key) ?? (defaults.findIndex(d => d.key === b.key) + saved.length)))
}

export async function GET() {
  try {
    await requireAuthenticatedUser()
    const { data, error } = await createAdminClient().from('impostazioni').select('valore').eq('chiave', KEY).maybeSingle()
    if (error) throw error
    return reply({ categories: normalize(data?.valore) })
  } catch (error) { return fail(error) }
}

export async function POST(request: Request) {
  try {
    await requireAuthenticatedUser()
    if (request.headers.get('sec-fetch-site') === 'cross-site' || (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin)) return reply({ error: 'Richiesta non consentita' }, 403)
    const body = await request.json()
    if (!Array.isArray(body?.categories) || body.categories.length > 100) return reply({ error: 'Elenco categorie non valido' }, 400)
    const categories = normalize(body.categories)
    const { data: existing, error: readError } = await createAdminClient().from('impostazioni').select('chiave').eq('chiave', KEY).maybeSingle()
    if (readError) throw readError
    const db = createAdminClient()
    const result = existing
      ? await db.from('impostazioni').update({ valore: JSON.stringify(categories) }).eq('chiave', KEY)
      : await db.from('impostazioni').insert({ chiave: KEY, valore: JSON.stringify(categories) })
    if (result.error) throw result.error
    return reply({ categories })
  } catch (error) { return fail(error) }
}
