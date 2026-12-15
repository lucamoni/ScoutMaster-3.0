import { randomUUID } from 'node:crypto'
import { requireRSUser, authorizationErrorResponse } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const failure = (error: unknown) => authorizationErrorResponse(error) || reply({ error: error instanceof Error ? error.message : 'Operazione non riuscita' }, 400)

function sameOrigin(request: Request) {
  if (
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin)
  ) throw Object.assign(new Error('Richiesta non consentita'), { status: 403 })
}

export async function POST(request: Request) {
  try {
    const user = await requireRSUser()
    sameOrigin(request)
    const input = await request.json() as Record<string, unknown>
    const eventId = typeof input.evento_id === 'string' ? input.evento_id : ''
    if (!uuid.test(eventId)) throw new Error('Evento non valido')

    const db = createAdminClient() as any
    const { data: event, error: eventError } = await db
      .from('eventi_buonacaccia')
      .select('id,branca')
      .eq('id', eventId)
      .maybeSingle()
    if (eventError || !event || !['R/S', 'RS'].includes(event.branca || '')) {
      throw new Error('Puoi candidarti soltanto agli eventi BuonaCaccia R/S')
    }

    const { data: existing, error: existingError } = await db
      .from('candidature_buonacaccia')
      .select('id,evento_id,user_id,stato_iscrizione,data_candidatura')
      .eq('evento_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (existingError) throw new Error('Impossibile verificare la candidatura')
    if (existing) return reply({ candidature: existing })

    const candidature = {
      id: randomUUID(),
      evento_id: eventId,
      ragazzo_id: null,
      user_id: user.id,
      stato_iscrizione: 'Interessato',
      quota_pagata: false,
      metodo_pagamento: null,
      data_candidatura: new Date().toISOString(),
      note: null,
    }
    const { data, error } = await db
      .from('candidature_buonacaccia')
      .insert(candidature)
      .select('id,evento_id,user_id,stato_iscrizione,data_candidatura')
      .single()
    if (error || !data) throw new Error('Impossibile inviare la candidatura')
    return reply({ candidature: data }, 201)
  } catch (error) {
    return failure(error)
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireRSUser()
    sameOrigin(request)
    const input = await request.json() as Record<string, unknown>
    const id = typeof input.id === 'string' ? input.id : ''
    if (!uuid.test(id)) throw new Error('Candidatura non valida')

    const db = createAdminClient() as any
    const { data: existing, error: readError } = await db
      .from('candidature_buonacaccia')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (readError) throw new Error('Impossibile verificare la candidatura')
    if (!existing) throw new Error('Candidatura non disponibile')

    const { error } = await db
      .from('candidature_buonacaccia')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
    if (error) throw new Error('Impossibile annullare la candidatura')
    return reply({ ok: true })
  } catch (error) {
    return failure(error)
  }
}
