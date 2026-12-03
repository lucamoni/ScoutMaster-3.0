import { requireRole, requireRSUser, authorizationErrorResponse } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { resolveConfiguredAnnualYear } from '@/lib/annualRoster/server'

export const dynamic = 'force-dynamic'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const failure = (error: unknown) => authorizationErrorResponse(error) || reply({ error: error instanceof Error ? error.message : 'Operazione non riuscita' }, 400)
function sameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin)) {
    throw new Error('Richiesta non consentita')
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    let isRS = false
    try { await requireRSUser(); isRS = true } catch (error) { if (!(error instanceof Error) || error.message !== 'Funzione riservata agli account Rover e Scolta') throw error; await requireRole(['capo']) }
    sameOrigin(request)
    const { id } = await context.params
    if (!uuid.test(id)) throw new Error('Riunione non valida')
    const input = await request.json()
    const db = createAdminClient() as any
    const { data: current, error: currentError } = await db.from('riunioni_reparto').select('id,anno_scout,data').eq('id', id).maybeSingle()
    if (currentError || !current) throw new Error('Riunione non trovata')
    if (isRS) {
      const activeYear = await resolveConfiguredAnnualYear()
      if (current.anno_scout !== activeYear) throw new Error('Puoi aggiornare soltanto le presenze dell’anno scout corrente')
      if (!input || typeof input !== 'object' || Object.keys(input).some(key => key !== 'presenze')) throw new Error('L’account R/S può modificare soltanto le presenze')
      if (!Array.isArray(input.presenze) || input.presenze.length > 500) throw new Error('Elenco presenze non valido')
      for (const row of input.presenze) {
        if (!row || typeof row.ragazzo_id !== 'string' || !uuid.test(row.ragazzo_id) || typeof row.presente !== 'boolean') throw new Error('Presenza non valida')
        const { data, error } = await db.from('presenze_riunioni').update({ presente: row.presente }).eq('riunione_id', id).eq('ragazzo_id', row.ragazzo_id).select('id').maybeSingle()
        if (error || !data) throw new Error('Una o più presenze non sono state salvate. Aggiorna il registro e riprova')
      }
      const { data: meeting, error } = await db.from('riunioni_reparto').select('*').eq('id', id).single()
      if (error || !meeting) throw new Error('Riunione non trovata')
      const { data: presenze, error: attendanceError } = await db.from('presenze_riunioni').select('*').eq('riunione_id', id).order('cognome').order('nome')
      if (attendanceError) throw new Error('Impossibile rileggere il registro')
      return reply({ meeting: { ...meeting, presenze: presenze || [] } })
    }
    const changes: Record<string, unknown> = {}
    if (input?.data !== undefined) {
      if (typeof input.data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.data)) throw new Error('Data non valida')
      const date = new Date(input.data + 'T12:00:00Z')
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== input.data) throw new Error('Data non valida')
      const [start, end] = current.anno_scout.split('-')
      if (input.data < `${start}-10-01` || input.data > `${end}-09-30`) throw new Error('La data deve rientrare nell’anno scout della riunione')
      changes.data = input.data
    }
    if (input?.titolo !== undefined) {
      if (typeof input.titolo !== 'string' || !input.titolo.trim() || input.titolo.trim().length > 160) throw new Error('Titolo non valido')
      changes.titolo = input.titolo.trim()
    }
    if (input?.note !== undefined) {
      if (typeof input.note !== 'string' || input.note.trim().length > 4000) throw new Error('Note non valide')
      changes.note = input.note.trim()
    }
    if (Object.keys(changes).length) {
      const { error } = await db.from('riunioni_reparto').update({ ...changes, updated_at: new Date().toISOString() }).eq('id', id)
      if (error) throw new Error('Impossibile aggiornare la riunione')
    }
    if (input?.presenze !== undefined) {
      if (!Array.isArray(input.presenze) || input.presenze.length > 500) throw new Error('Elenco presenze non valido')
      for (const row of input.presenze) {
        if (!row || typeof row.ragazzo_id !== 'string' || !uuid.test(row.ragazzo_id) || typeof row.presente !== 'boolean') throw new Error('Presenza non valida')
        const { data, error } = await db.from('presenze_riunioni').update({ presente: row.presente }).eq('riunione_id', id).eq('ragazzo_id', row.ragazzo_id).select('id').maybeSingle()
        if (error || !data) throw new Error('Una o più presenze non sono state salvate. Aggiorna il registro e riprova')
      }
    }
    const { data: meeting, error } = await db.from('riunioni_reparto').select('*').eq('id', id).single()
    if (error || !meeting) throw new Error('Riunione non trovata')
    const { data: presenze, error: attendanceError } = await db.from('presenze_riunioni').select('*').eq('riunione_id', id).order('cognome').order('nome')
    if (attendanceError) throw new Error('Impossibile rileggere il registro')
    return reply({ meeting: { ...meeting, presenze: presenze || [] } })
  } catch (error) { return failure(error) }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireRole(['capo'])
    sameOrigin(request)
    const { id } = await context.params
    if (!uuid.test(id)) throw new Error('Riunione non valida')
    const { error } = await (createAdminClient() as any).from('riunioni_reparto').delete().eq('id', id)
    if (error) throw new Error('Impossibile eliminare la riunione')
    return reply({ success: true })
  } catch (error) { return failure(error) }
}