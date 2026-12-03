import { requireRole, requireRSUser, authorizationErrorResponse } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAnnualBoys, resolveAnnualYear, resolveConfiguredAnnualYear } from '@/lib/annualRoster/server'

export const dynamic = 'force-dynamic'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const failure = (error: unknown) => authorizationErrorResponse(error) || reply({ error: error instanceof Error ? error.message : 'Operazione non riuscita' }, 400)
function sameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin)) {
    throw Object.assign(new Error('Richiesta non consentita'), { status: 403 })
  }
}
function validDate(value: unknown, year: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T12:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false
  const [start, end] = year.split('-')
  return value >= `${start}-10-01` && value <= `${end}-09-30`
}

export async function GET(request: Request) {
  try {
    let isRS = false
    try { await requireRSUser(); isRS = true } catch (error) { if (error instanceof Error && error.message === 'Funzione riservata agli account Rover e Scolta') await requireRole(['capo']); else throw error }
    const requestedYear = isRS ? undefined : new URL(request.url).searchParams.get('year') || undefined
    const year = isRS ? await resolveConfiguredAnnualYear() : await resolveAnnualYear(requestedYear)
    const db = createAdminClient() as any
    const { data: meetings, error } = await db.from('riunioni_reparto').select('*').eq('anno_scout', year).order('data', { ascending: false }).order('created_at', { ascending: false })
    if (error) throw new Error('Impossibile caricare le riunioni')
    const ids = (meetings || []).map((item: any) => item.id)
    let attendance: any[] = []
    if (ids.length) {
      const result = await db.from('presenze_riunioni').select('*').in('riunione_id', ids).order('cognome').order('nome')
      if (result.error) throw new Error('Impossibile caricare le presenze')
      attendance = result.data || []
    }
    return reply({ year, meetings: (meetings || []).map((meeting: any) => ({ ...meeting, presenze: attendance.filter(row => row.riunione_id === meeting.id) })) })
  } catch (error) { return failure(error) }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireRole(['capo'])
    sameOrigin(request)
    const input = await request.json()
    const year = await resolveAnnualYear(input?.anno_scout)
    const titolo = typeof input?.titolo === 'string' ? input.titolo.trim() : ''
    const note = typeof input?.note === 'string' ? input.note.trim() : ''
    if (!titolo || titolo.length > 160) throw new Error('Inserisci un titolo (massimo 160 caratteri)')
    if (note.length > 4000) throw new Error('Le note sono troppo lunghe')
    if (!validDate(input?.data, year)) throw new Error('La data deve rientrare nell’anno scout selezionato')
    const boys = await getAnnualBoys(year, false)
    if (!boys.length) throw new Error('Non ci sono ragazzi attivi nell’anagrafica di questo anno scout')
    const db = createAdminClient() as any
    const { data: meeting, error } = await db.from('riunioni_reparto').insert({ anno_scout: year, data: input.data, titolo, note, created_by: user.id }).select('*').single()
    if (error || !meeting) throw new Error('Impossibile creare la riunione')
    const rows = boys.map(boy => ({ riunione_id: meeting.id, ragazzo_id: boy.id, nome: boy.nome, cognome: boy.cognome, squadriglia: boy.pattuglia || '', presente: false }))
    const inserted = await db.from('presenze_riunioni').insert(rows)
    if (inserted.error) {
      await db.from('riunioni_reparto').delete().eq('id', meeting.id)
      throw new Error('Riunione non salvata: impossibile inizializzare il registro presenze')
    }
    return reply({ meeting: { ...meeting, presenze: rows } }, 201)
  } catch (error) { return failure(error) }
}