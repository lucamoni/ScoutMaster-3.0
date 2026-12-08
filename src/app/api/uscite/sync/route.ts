import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizationErrorResponse, requireRole } from '@/lib/security/auth'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getCurrentAnnoScout, toCanonicalMetodo } from '@/lib/utils/payment'

const PRESENCE_STATES = new Set(['Presente', 'Assente', 'Pendolare'])

export async function POST(request: Request) {
  let actorId: string | null = null
  let targetEventId: string | null = null
  let targetBoyIds: string[] = []
  try {
    const auth = await requireRole(['admin', 'capo', 'tesoriere'])
    actorId = auth.user.id
    const body = await request.json() as {
      ragazziIds?: string[]
      eventoId?: string
      statoPresenza?: string
      riscosso?: boolean
      metodoPagamento?: string
      quotaDovuta?: number | null
      aggiornaMetodoEvento?: boolean
    }
    const { ragazziIds, eventoId, statoPresenza, riscosso, metodoPagamento, quotaDovuta, aggiornaMetodoEvento } = body
    targetEventId = eventoId || null
    targetBoyIds = Array.isArray(ragazziIds) ? ragazziIds : []

    if (!eventoId || !Array.isArray(ragazziIds) || ragazziIds.length === 0
      || ragazziIds.some(id => typeof id !== 'string' || !id)
      || new Set(ragazziIds).size !== ragazziIds.length) {
      return NextResponse.json({ success: false, error: 'Dati mancanti o duplicati (eventoId / ragazziIds)' }, { status: 400 })
    }
    if (statoPresenza !== undefined && !PRESENCE_STATES.has(statoPresenza)) {
      return NextResponse.json({ success: false, error: 'Stato presenza non valido' }, { status: 400 })
    }
    if (riscosso !== undefined && typeof riscosso !== 'boolean') {
      return NextResponse.json({ success: false, error: 'Stato pagamento non valido' }, { status: 400 })
    }
    if (quotaDovuta !== undefined && quotaDovuta !== null
      && (!Number.isFinite(Number(quotaDovuta)) || Number(quotaDovuta) < 0)) {
      return NextResponse.json({ success: false, error: 'La quota dovuta deve essere un importo valido e non negativo' }, { status: 400 })
    }

    const supabase = createAdminClient()
    const { data: evento, error: eventoError } = await supabase
      .from('eventi').select('*').eq('id', eventoId).maybeSingle()
    if (eventoError) throw eventoError
    if (!evento) return NextResponse.json({ success: false, error: 'Evento non trovato' }, { status: 404 })

    const targetMetodo = metodoPagamento == null
      ? toCanonicalMetodo(evento.metodo_pagamento, 'Contanti')
      : toCanonicalMetodo(metodoPagamento, 'Contanti')

    const eventDate = evento.data_inizio ? new Date(`${evento.data_inizio}T12:00:00Z`) : new Date()
    const [{ data: ragazziList }, { data: existingParts, error: partsError }] = await Promise.all([
      getAnnualBoys(getCurrentAnnoScout(eventDate), true)
        .then(data => ({ data: data.filter(boy => ragazziIds.includes(boy.id)) })),
      supabase.from('partecipazioni_eventi').select('*').eq('evento_id', eventoId).in('ragazzo_id', ragazziIds)
    ])
    if (partsError) throw partsError
    if (!ragazziList || ragazziList.length !== ragazziIds.length) {
      return NextResponse.json({ success: false, error: 'Uno o più ragazzi non risultano nell’anagrafica dell’anno dell’evento' }, { status: 400 })
    }

    const existingByBoy = new Map((existingParts || []).map(part => [part.ragazzo_id, part]))
    const payload = ragazziIds.map(ragazzoId => {
      const existing = existingByBoy.get(ragazzoId)
      return {
        ...(existing?.id ? { id: existing.id } : {}),
        ragazzo_id: ragazzoId,
        evento_id: eventoId,
        stato_presenza: statoPresenza ?? existing?.stato_presenza ?? 'Presente',
        riscosso: riscosso ?? existing?.riscosso ?? false,
        metodo_pagamento: metodoPagamento == null
          ? (existing?.metodo_pagamento || targetMetodo)
          : targetMetodo,
        quota_dovuta: quotaDovuta !== undefined ? quotaDovuta : (existing?.quota_dovuta ?? null),
      }
    })

    // Il trigger DB è l'unica fonte di verità per la Cassa: stato partecipazione
    // e movimento collegato vengono confermati nella stessa transazione PostgreSQL.
    const { data: saved, error: saveError } = await supabase
      .from('partecipazioni_eventi')
      .upsert(payload, { onConflict: 'ragazzo_id, evento_id' })
      .select('*')
    if (saveError) throw saveError
    if (!saved || saved.length !== ragazziIds.length) {
      throw new Error('Salvataggio incompleto: non tutte le partecipazioni sono state confermate')
    }

    let updatedEventoMetodo: string | null = null
    let warning: string | null = null
    if (metodoPagamento != null && aggiornaMetodoEvento !== false) {
      const { error: methodError } = await supabase
        .from('eventi').update({ metodo_pagamento: targetMetodo }).eq('id', eventoId)
      if (methodError) {
        warning = 'Pagamenti salvati, ma non è stato aggiornato il metodo predefinito dell’evento.'
        console.error('[PAYMENT SYNC] Metodo evento non aggiornato', { eventoId, error: methodError })
      } else {
        updatedEventoMetodo = targetMetodo
      }
    }

    const { error: auditError } = await supabase.from('payment_audit_logs').insert({
      actor_id: actorId,
      source_table: 'api_sync',
      source_id: eventoId,
      operation: 'SYNC',
      evento_id: eventoId,
      before_data: { ragazzi_ids: ragazziIds },
      after_data: { ragazzi_ids: ragazziIds, riscosso: riscosso ?? null, metodo_pagamento: metodoPagamento ?? null, count: saved.length },
    })
    if (auditError) {
      console.error('[PAYMENT AUDIT] Operazione salvata ma marker audit non scritto', auditError)
      warning = [warning, 'Pagamento salvato, ma non è stato possibile registrare il riepilogo nello storico.'].filter(Boolean).join(' ')
    }

    return NextResponse.json({ success: true, updatedPartecipazioni: saved, updatedEventoMetodo, warning, count: saved.length })
  } catch (error: unknown) {
    const authResponse = authorizationErrorResponse(error)
    if (authResponse) return authResponse
    const err = error as Error
    console.error('[PAYMENT SYNC] Errore sincronizzazione evento', err)
    if (actorId && targetEventId) {
      try {
        const supabase = createAdminClient()
        const { error: auditError } = await supabase.from('payment_audit_logs').insert({
          actor_id: actorId,
          source_table: 'api_sync',
          source_id: targetEventId,
          operation: 'SYNC',
          evento_id: targetEventId,
          before_data: { ragazzi_ids: targetBoyIds },
          after_data: {},
          outcome: 'FAILED',
          error_message: (err.message || 'Errore interno server').slice(0, 1000),
        })
        if (auditError) console.error('[PAYMENT AUDIT] Impossibile registrare il fallimento', auditError)
      } catch (auditFailure) {
        console.error('[PAYMENT AUDIT] Errore durante la registrazione del fallimento', auditFailure)
      }
    }
    return NextResponse.json({ success: false, error: err.message || 'Errore interno server' }, { status: 500 })
  }
}
