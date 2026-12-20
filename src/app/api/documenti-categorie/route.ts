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
  const configured = !!parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed as any).version === 2 && Array.isArray((parsed as any).categories)
  const saved = configured ? (parsed as any).categories : Array.isArray(parsed) ? parsed : []
  const system = defaults.flatMap(item => {
    const stored = saved.find((entry: any) => entry?.key === item.key)
    if (configured && !stored) return []
    return [{ ...item, label: typeof stored?.label === 'string' && stored.label.trim() ? stored.label.trim().slice(0, 80) : item.label, active: stored ? stored.active !== false : true }]
  })
  const custom = saved.filter((item: any) => item && typeof item.key === 'string' && typeof item.label === 'string' && !defaults.some(d => d.key === item.key) && /^[a-z0-9_]{3,60}$/.test(item.key) && item.label.trim().length > 0 && item.label.length <= 80)
    .map((item: any) => ({ key: item.key, label: item.label.trim(), system: false, active: item.active !== false }))
  const result = [...system, ...custom]
  const order = new Map(saved.filter((item: any) => item && typeof item.key === 'string').map((item: any, index: number) => [item.key, index]))
  return result.sort((a, b) => (order.get(a.key) ?? 10000) - (order.get(b.key) ?? 10000))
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
    const categories = normalize({ version: 2, categories: body.categories })
    const { data: existing, error: readError } = await createAdminClient().from('impostazioni').select('chiave').eq('chiave', KEY).maybeSingle()
    if (readError) throw readError
    const db = createAdminClient()
    const result = existing
      ? await db.from('impostazioni').update({ valore: JSON.stringify({ version: 2, categories }) }).eq('chiave', KEY)
      : await db.from('impostazioni').insert({ chiave: KEY, valore: JSON.stringify({ version: 2, categories }) })
    if (result.error) throw result.error
    return reply({ categories })
  } catch (error) { return fail(error) }
}
