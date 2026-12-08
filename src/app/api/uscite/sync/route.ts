import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizationErrorResponse, requireRole } from '@/lib/security/auth'
import { getAnnualBoys } from '@/lib/annualRoster/server'
import { getCurrentAnnoScout } from '@/lib/utils/payment'
import { toCanonicalMetodo } from '@/lib/utils/payment'

export async function POST(request: Request) {
  let rollbackPaymentChanges: (() => Promise<void>) | null = null
  let auditClient: ReturnType<typeof createAdminClient> | null = null
  let operationContext: {
    actorId?: string
    eventoId?: string
    ragazziIds?: string[]
    beforeState?: Record<string, unknown>
    afterState?: Record<string, unknown>
  } = {}
  const writeOperationAudit = async (outcome: 'SUCCESS' | 'FAILED', errorMessage?: string) => {
    if (!auditClient || !operationContext.actorId) return
    try {
      const beforeParts = (operationContext.beforeState?.participations || []) as Array<Record<string, unknown>>
      const afterParts = (operationContext.afterState?.participations || []) as Array<Record<string, unknown>>
      const singleBefore = beforeParts.length === 1 ? beforeParts[0] : null
      const singleAfter = afterParts.length === 1 ? afterParts[0] : null
      const { error } = await (auditClient as any).from('payment_audit_logs').insert({
        actor_id: operationContext.actorId,
        source_table: 'api_sync',
        source_id: operationContext.eventoId,
        operation: 'SYNC',
        ragazzo_id: operationContext.ragazziIds?.length === 1 ? operationContext.ragazziIds[0] : null,
        evento_id: operationContext.eventoId,
        paid_before: singleBefore?.riscosso ?? null,
        paid_after: singleAfter?.riscosso ?? null,
        amount_before: singleBefore?.quota_dovuta ?? null,
        amount_after: singleAfter?.quota_dovuta ?? null,
        method_before: singleBefore?.metodo_pagamento ?? null,
        method_after: singleAfter?.metodo_pagamento ?? null,
        outcome,
        error_message: errorMessage || null,
        before_data: operationContext.beforeState || {},
        after_data: operationContext.afterState || {}
      })
      if (error) throw error
    } catch (error) {
      console.error('[PAYMENT_AUDIT_WRITE_FAILED]', JSON.stringify({
        eventoId: operationContext.eventoId,
        outcome,
        error: error instanceof Error ? error.message : 'Errore scrittura audit'
      }))
    }
  }
  try {
    const { user } = await requireRole(['admin', 'capo', 'tesoriere'])
    const body = await request.json()
    const { 
      ragazziIds, 
      eventoId, 
      statoPresenza, 
      riscosso, 
      metodoPagamento, 
      quotaDovuta,
      aggiornaMetodoEvento
    } = body as {
      ragazziIds: string[]
      eventoId: string
      statoPresenza?: string
      riscosso?: boolean
      metodoPagamento?: string
      quotaDovuta?: number | null
      aggiornaMetodoEvento?: boolean
    }
    operationContext = { actorId: user.id, eventoId, ragazziIds: Array.isArray(ragazziIds) ? ragazziIds : [] }

    if (!eventoId || !ragazziIds || !Array.isArray(ragazziIds) || ragazziIds.length === 0) {
      return NextResponse.json({ error: 'Dati mancanti (eventoId o ragazziIds)' }, { status: 400 })
    }
    if (quotaDovuta != null && (!Number.isFinite(Number(quotaDovuta)) || Number(quotaDovuta) < 0)) {
      return NextResponse.json({ error: 'La quota dovuta deve essere un importo valido e non negativo' }, { status: 400 })
    }

    if (statoPresenza !== undefined && !['Presente', 'Assente', 'Pendolare'].includes(statoPresenza)) {
      return NextResponse.json({ error: 'Stato presenza non valido' }, { status: 400 })
    }
    if (new Set(ragazziIds).size !== ragazziIds.length) {
      return NextResponse.json({ error: 'Elenco ragazzi duplicato' }, { status: 400 })
    }

    const supabase = createAdminClient()
    auditClient = supabase

    // 1. Recupera l'evento target
    const { data: evento, error: eventoError } = await supabase
      .from('eventi')
      .select('*')
      .eq('id', eventoId)
      .maybeSingle()

    if (eventoError) throw eventoError
    if (!evento) {
      return NextResponse.json({ error: 'Evento non trovato' }, { status: 404 })
    }

    // 2. Se metodoPagamento è specificato dall'utente, aggiorna l'evento
    let targetEventoMetodo = toCanonicalMetodo(evento.metodo_pagamento, 'Bonifico')
    if (metodoPagamento !== undefined && metodoPagamento !== null) {
      const canonicalMet = toCanonicalMetodo(metodoPagamento, 'Bonifico')
      targetEventoMetodo = canonicalMet
    }

    // 3. Batch Fetch: Ragazzi & Partecipazioni Esistenti
    const [ragazziList, existingPartsResult] = await Promise.all([
      getAnnualBoys(getCurrentAnnoScout(new Date(`${evento.data_inizio}T12:00:00Z`)), true)
        .then(data => data.filter(boy => ragazziIds.includes(boy.id))),
      supabase.from('partecipazioni_eventi').select('*').eq('evento_id', eventoId).in('ragazzo_id', ragazziIds)
    ])
    if (existingPartsResult.error) throw existingPartsResult.error
    const existingParts = existingPartsResult.data || []

    if (!ragazziList || ragazziList.length !== ragazziIds.length) {
      return NextResponse.json({ error: 'Ragazzi non presenti nell’anagrafica dell’anno dell’evento' }, { status: 400 })
    }
    const ragazziMap = new Map(ragazziList.map(r => [r.id, r]))
    const existingPartsMap = new Map(existingParts.map(p => [p.ragazzo_id, p]))
    operationContext.beforeState = {
      participations: ragazziIds.map(ragazzoId => {
        const part = existingPartsMap.get(ragazzoId)
        return part ? {
          ragazzo_id: ragazzoId,
          stato_presenza: part.stato_presenza,
          riscosso: part.riscosso,
          metodo_pagamento: part.metodo_pagamento,
          quota_dovuta: part.quota_dovuta
        } : { ragazzo_id: ragazzoId, exists: false }
      })
    }

    // 4. Prepara payload batch per partecipazioni_eventi
    const partPayloads = ragazziIds.map(rId => {
      const existingPart = existingPartsMap.get(rId)
      const newStato = statoPresenza !== undefined ? statoPresenza : (existingPart?.stato_presenza || 'Presente')
      const newRiscosso = riscosso !== undefined ? riscosso : (existingPart?.riscosso || false)
      const newMetodo = toCanonicalMetodo(
        metodoPagamento !== undefined 
          ? metodoPagamento 
          : (existingPart?.metodo_pagamento || targetEventoMetodo),
        'Bonifico'
      )
      const newQuota = quotaDovuta !== undefined ? quotaDovuta : (existingPart?.quota_dovuta ?? null)

      return {
        ...(existingPart?.id ? { id: existingPart.id } : {}),
        ragazzo_id: rId,
        evento_id: eventoId,
        stato_presenza: newStato,
        riscosso: newRiscosso,
        metodo_pagamento: newMetodo,
        quota_dovuta: newQuota
      }
    })
    operationContext.afterState = {
      participations: partPayloads.map(part => ({
        ragazzo_id: part.ragazzo_id,
        stato_presenza: part.stato_presenza,
        riscosso: part.riscosso,
        metodo_pagamento: part.metodo_pagamento,
        quota_dovuta: part.quota_dovuta
      }))
    }

    // Upsert batch partecipazioni
    const { data: initialSavedPartecipazioni, error: partErr } = await supabase
      .from('partecipazioni_eventi')
      .upsert(partPayloads, { onConflict: 'ragazzo_id, evento_id' })
      .select('*')

    if (partErr) throw partErr
    const savedPartecipazioni = initialSavedPartecipazioni

    const finalParts = savedPartecipazioni || []
    const finalPartsMap = new Map(finalParts.map(p => [p.ragazzo_id, p]))
    const rollbackPaymentStates = async () => {
      const results = await Promise.all(finalParts.map(part => {
        const previous = existingPartsMap.get(part.ragazzo_id)
        if (!previous) return supabase.from('partecipazioni_eventi').delete().eq('id', part.id)
        return supabase.from('partecipazioni_eventi').update({
          stato_presenza: previous.stato_presenza,
          riscosso: previous.riscosso,
          metodo_pagamento: previous.metodo_pagamento,
          quota_dovuta: previous.quota_dovuta,
          scheda_medica_consegnata: previous.scheda_medica_consegnata
        }).eq('id', part.id)
      }))
      const failed = results.find(result => result.error)
      if (failed?.error) throw new Error('Ripristino partecipazioni non riuscito: ' + failed.error.message)
    }
    rollbackPaymentChanges = rollbackPaymentStates
    if (finalParts.length !== ragazziIds.length) {
      throw new Error('Non tutte le partecipazioni sono state salvate')
    }

    // 5. Batch gestisci Registro Spese (Cassa)
    const partIds = finalParts.map(p => p.id).filter(Boolean)
    let existingSpeseMap = new Map<string, any>()

    if (partIds.length > 0) {
      const { data: existingSpese, error: existingSpeseError } = await supabase
        .from('registro_spese')
        .select('*')
        .in('partecipazione_evento_id', partIds)

      if (existingSpeseError) throw existingSpeseError
      existingSpeseMap = new Map((existingSpese || []).map(s => [s.partecipazione_evento_id || '', s]))
    }

    const dateStr = new Date().toISOString().split('T')[0]
    const speseToUpsert: any[] = []
    const speseIdsToDelete: string[] = []

    for (const rId of ragazziIds) {
      const part = finalPartsMap.get(rId)
      if (!part) continue

      const existingSpesa = existingSpeseMap.get(part.id)
      const isRiscosso = part.riscosso === true
      const effectiveQuota = (part.quota_dovuta !== null && part.quota_dovuta !== undefined)
        ? Number(part.quota_dovuta)
        : Number(evento.quota_standard || 0)
      if (!Number.isFinite(effectiveQuota) || effectiveQuota < 0) {
        throw new Error(`Quota non valida per il ragazzo ${rId}`)
      }
      const canonicalMetodo = toCanonicalMetodo(part.metodo_pagamento || targetEventoMetodo, 'Bonifico')
      const rag = ragazziMap.get(rId)

      if (isRiscosso) {
        speseToUpsert.push({
          ...(existingSpesa?.id ? { id: existingSpesa.id } : {}),
          importo: effectiveQuota,
          metodo: canonicalMetodo,
          voce_spesa: `Evento: ${evento.nome_evento}`,
          tipo_movimento: 'ENTRATA',
          data: existingSpesa?.data || evento.data_inizio || dateStr,
          ragazzo_id: rId,
          partecipazione_evento_id: part.id,
          note: `Pagamento ${evento.nome_evento} - ${rag?.nome || ''} ${rag?.cognome || ''}`.trim()
        })
      } else {
        if (existingSpesa?.id) {
          speseIdsToDelete.push(existingSpesa.id)
        }
      }
    }

    // Exec batch upsert spese & batch delete. Never report success if the
    // ledger rejected a movement (for example because the year is closed).
    if (speseToUpsert.length > 0) {
      const { error: spesaErr } = await supabase.from('registro_spese').upsert(speseToUpsert).select()
      if (spesaErr) throw spesaErr
    }

    if (speseIdsToDelete.length > 0) {
      const { error: deleteError } = await supabase
        .from('registro_spese')
        .delete()
        .in('id', speseIdsToDelete)

      if (deleteError) throw deleteError
    }

    if (metodoPagamento !== undefined && metodoPagamento !== null && aggiornaMetodoEvento !== false) {
      const { error: methodError } = await supabase
        .from('eventi')
        .update({ metodo_pagamento: targetEventoMetodo })
        .eq('id', eventoId)
      if (methodError) throw methodError
    }

    await writeOperationAudit('SUCCESS')
    return NextResponse.json({
      success: true,
      updatedPartecipazioni: finalParts,
      updatedEventoMetodo: metodoPagamento != null && aggiornaMetodoEvento !== false ? targetEventoMetodo : null,
      count: finalParts.length
    })

  } catch (error: unknown) {
    const authResponse = authorizationErrorResponse(error)
    if (authResponse) return authResponse

    const err = error instanceof Error ? error : new Error('Errore interno server')
    let rollbackError: string | null = null
    if (rollbackPaymentChanges) {
      try {
        await rollbackPaymentChanges()
      } catch (rollbackFailure) {
        rollbackError = rollbackFailure instanceof Error ? rollbackFailure.message : 'Ripristino non riuscito'
      }
    }
    await writeOperationAudit('FAILED', rollbackError ? `${err.message}. ${rollbackError}` : err.message)
    console.error('[PAYMENT_SYNC_FAILED]', JSON.stringify({
      ...operationContext,
      error: err.message,
      rollbackError
    }))
    return NextResponse.json({
      error: rollbackError ? `${err.message}. ${rollbackError}` : err.message
    }, { status: 500 })
  }
}
