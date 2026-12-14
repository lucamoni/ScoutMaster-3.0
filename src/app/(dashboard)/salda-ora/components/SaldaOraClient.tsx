'use client'

import { annualBoyUpdate } from '@/lib/annualRoster/client'
import React, { useState, useEffect } from 'react'
import { Database } from '@/types/database.types'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { 
  Search, 
  CheckCircle2, 
  CreditCard, 
  Calendar, 
  Users, 
  Wallet, 
  Sparkles, 
  CheckCheck,
  Shield,
  Loader2,
  X,
  ArrowLeft
} from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { normalizeAnnoScout } from '@/lib/utils/payment'
import { calculateScoutDebt, getEventIdsToSettle, getScoutMonthsUpTo, ScoutFeeMonth } from '@/lib/utils/debts'
import { getIndividualMonthlyQuotaAmount, getMonthlyQuotaAccountingDate } from '@/lib/utils/monthlyQuota'

type Ragazzo = Database['public']['Tables']['ragazzi']['Row']
type Evento = Database['public']['Tables']['eventi']['Row']
type Partecipazione = Database['public']['Tables']['partecipazioni_eventi']['Row']
type Quota = Database['public']['Tables']['quote_mensili']['Row']
type Pattuglia = Database['public']['Tables']['pattuglie']['Row']

type QuotaMonth = ScoutFeeMonth

const MONTH_LABELS: Record<QuotaMonth, string> = {
  novembre: 'Novembre',
  dicembre: 'Dicembre',
  gennaio: 'Gennaio',
  febbraio: 'Febbraio',
  marzo: 'Marzo',
  aprile: 'Aprile',
  maggio: 'Maggio',
  giugno: 'Giugno',
}

export default function SaldaOraClient({
  initialRagazzi,
  eventi,
  partecipazioni: initialPartecipazioni,
  quote: initialQuote,
  pattuglie,
  quotaMensileStandard,
  quotaCensimentoStandard,
  quotaCensimentoFratelli = '35',
  currentYear
}: {
  initialRagazzi: Ragazzo[]
  eventi: Evento[]
  partecipazioni: Partecipazione[]
  quote: Quota[]
  pattuglie: Pattuglia[]
  quotaMensileStandard: string
  quotaCensimentoStandard: string
  quotaCensimentoFratelli?: string
  currentYear: string
}) {
  const supabase = createClient()
  const [ragazzi, setRagazzi] = useState<Ragazzo[]>(initialRagazzi)
  const [partecipazioni, setPartecipazioni] = useState<Partecipazione[]>(initialPartecipazioni)
  const [quote, setQuote] = useState<Quota[]>(initialQuote)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterPattuglia, setFilterPattuglia] = useState<string>('TUTTE')
  const [loadingBoyId, setLoadingBoyId] = useState<string | null>(null)

  // Dialog Gestisci Pagamenti Modal
  const [selectedBoyForModal, setSelectedBoyForModal] = useState<Ragazzo | null>(null)
  const [modalSelections, setModalSelections] = useState<{
    censimento: boolean
    metodo: 'Contanti' | 'Bonifico'
    months: string[]
    eventi: string[]
  }>({ censimento: false, metodo: 'Contanti', months: [], eventi: [] })

  const quotaMensileNum = Number(quotaMensileStandard)
  const quotaCensimentoNum = Number(quotaCensimentoStandard)
  const activeMonths = getScoutMonthsUpTo(new Date(), currentYear)

  const router = useRouter()
  useEffect(() => { setRagazzi(initialRagazzi) }, [initialRagazzi])
  useEffect(() => { setQuote(initialQuote) }, [initialQuote])
  useEffect(() => { setPartecipazioni(initialPartecipazioni) }, [initialPartecipazioni])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 150) }
    let channel = supabase.channel('salda_ora_realtime')
    for (const table of ['ragazzi', 'quote_mensili', 'partecipazioni_eventi', 'eventi', 'impostazioni']) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    }
    channel.subscribe()
    window.addEventListener('focus', refresh)
    return () => { clearTimeout(timer); window.removeEventListener('focus', refresh); supabase.removeChannel(channel) }
  }, [supabase, router])

  // Helper per calcolare le pendenze dettagliate di un ragazzo
  const computeBoyDebt = (ragazzo: Ragazzo) => {
    return calculateScoutDebt({
      scout: ragazzo,
      quote,
      events: eventi,
      participations: partecipazioni,
      currentYear,
      activeMonths,
      monthlyFee: quotaMensileNum,
      censusFee: quotaCensimentoNum,
    })
  }



  const syncEventoPagamento = async (
    ragazzoId: string,
    eventoId: string,
    riscosso: boolean,
    metodo?: string
  ) => {
    const response = await fetch('/api/uscite/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ragazziIds: [ragazzoId],
        eventoId,
        riscosso,
        ...(metodo ? { metodoPagamento: metodo } : {}),
        // Il metodo scelto per questo ragazzo non deve cambiare il metodo
        // predefinito dell'evento per tutte le altre partecipazioni.
        aggiornaMetodoEvento: false,
      }),
    })

    const result = await response.json()
    if (!response.ok) {
      throw new Error(result.error || 'Impossibile aggiornare il pagamento evento')
    }

    const updated = result.updatedPartecipazioni?.[0] as Partecipazione | undefined
    if (updated) {
      setPartecipazioni(prev => [
        ...prev.filter(p => !(p.ragazzo_id === ragazzoId && p.evento_id === eventoId)),
        updated,
      ])
    }
  }

  const syncQuotaMovement = async (
    ragazzo: Ragazzo,
    quotaId: string,
    month: QuotaMonth,
    paid: boolean,
    metodo?: string
  ) => {
    if (!paid) {
      const { error } = await supabase
        .from('registro_spese')
        .delete()
        .eq('quota_mensile_id', quotaId)
        .eq('riferimento_quota', month)
      if (error) throw error
      return
    }

    const { data: existing, error: lookupError } = await supabase
      .from('registro_spese')
      .select('id, metodo')
      .eq('quota_mensile_id', quotaId)
      .eq('riferimento_quota', month)
      .maybeSingle()

    if (lookupError) throw lookupError

    const effectiveMetodo = metodo ?? existing?.metodo ?? 'Contanti'
    if (existing) {
      if (metodo && existing.metodo !== effectiveMetodo) {
        const { error } = await supabase
          .from('registro_spese')
          .update({ metodo: effectiveMetodo })
          .eq('id', existing.id)
        if (error) throw error
      }
      return
    }

    const quotaRecord = quote.find(item => item.id === quotaId)
    const { error } = await supabase.from('registro_spese').insert({
      importo: getIndividualMonthlyQuotaAmount(quotaRecord ? [quotaRecord] : [], quotaMensileNum),
      metodo: effectiveMetodo,
      voce_spesa: 'Quota Mensile',
      tipo_movimento: 'ENTRATA',
      data: getMonthlyQuotaAccountingDate(currentYear, quotaRecord?.data_contabile),
      ragazzo_id: ragazzo.id,
      quota_mensile_id: quotaId,
      riferimento_quota: month,
      note: `Quota ${MONTH_LABELS[month]} - ${ragazzo.nome} ${ragazzo.cognome}`,
    })

    if (error) throw error
  }

  // Azione 1: Salda Tutto per un singolo ragazzo in 1-Click
  const handleSaldaTutto = async (ragazzo: Ragazzo) => {
    setLoadingBoyId(ragazzo.id)
    const debtInfo = computeBoyDebt(ragazzo)
    const normYear = normalizeAnnoScout(currentYear)
    let censusAttempted = false
    let monthlyAttempted = false
    let savedQuoteId: string | null = null
    const attemptedEventIds: string[] = []
    toast.loading(`Salvataggio in corso per ${ragazzo.nome}...`, { id: `salda-${ragazzo.id}` })

    try {
      // A. Salda Censimento e registra l'entrata in prima nota.
      if (debtInfo.censimentoDue) {
        censusAttempted = true
        const { error: censusError } = await annualBoyUpdate(ragazzo.id, { quota_censimento: true } as Database['public']['Tables']['ragazzi']['Update'], currentYear)

        if (censusError) {
          throw censusError
        }

        setRagazzi(prev => prev.map(r => r.id === ragazzo.id ? { ...r, quota_censimento: true } : r))
      }

      // B. Salda Quote Mensili
      if (debtInfo.unpaidMonths.length > 0) {
        monthlyAttempted = true
        const updatePayload: Record<string, boolean> = {}
        debtInfo.unpaidMonths.forEach(m => { updatePayload[m] = true })

        const { data: savedQuote, error: quoteError } = await supabase
          .from('quote_mensili')
          .upsert(
            { ragazzo_id: ragazzo.id, anno_scout: normYear, ...updatePayload },
            { onConflict: 'ragazzo_id,anno_scout' }
          )
          .select('*')
          .single()

        if (quoteError || !savedQuote) throw quoteError || new Error('Quota mensile non salvata')
        savedQuoteId = savedQuote.id
        for (const month of debtInfo.unpaidMonths) {
          await syncQuotaMovement(ragazzo, savedQuote.id, month, true)
        }

        setQuote(prev => [
          ...prev.filter(q => !(q.ragazzo_id === ragazzo.id && normalizeAnnoScout(q.anno_scout) === normYear)),
          savedQuote,
        ])
      }

      // C. Salda Eventi e crea i relativi movimenti di cassa
      for (const evento of debtInfo.unpaidEventDetails) {
        if (evento.eventoId) {
          attemptedEventIds.push(evento.eventoId)
          await syncEventoPagamento(ragazzo.id, evento.eventoId, true)
        }
      }

      router.refresh()
      toast.success(`Tutte le pendenze di ${ragazzo.nome} ${ragazzo.cognome} sono state saldate!`, { id: `salda-${ragazzo.id}` })
    } catch (err: any) {
      const rollbackErrors: string[] = []
      for (const eventoId of attemptedEventIds) {
        try {
          await syncEventoPagamento(ragazzo.id, eventoId, false)
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError instanceof Error ? rollbackError.message : `Evento ${eventoId}`)
        }
      }
      if (monthlyAttempted) {
        let quotaId = savedQuoteId
        if (!quotaId) {
          const { data: currentQuote, error: findQuoteError } = await supabase
            .from('quote_mensili')
            .select('id')
            .eq('ragazzo_id', ragazzo.id)
            .eq('anno_scout', normYear)
            .maybeSingle()
          if (findQuoteError) rollbackErrors.push(findQuoteError.message)
          quotaId = currentQuote?.id || null
        }
        if (quotaId && debtInfo.unpaidMonths.length) {
          const rollbackPayload = Object.fromEntries(
            debtInfo.unpaidMonths.map(month => [month, false])
          ) as Database['public']['Tables']['quote_mensili']['Update']
          const { error: rollbackError } = await supabase.from('quote_mensili').update(rollbackPayload).eq('id', quotaId)
          if (rollbackError) rollbackErrors.push(rollbackError.message)
        }
      }
      if (censusAttempted) {
        const { error: rollbackError } = await annualBoyUpdate(
          ragazzo.id,
          { quota_censimento: false } as Database['public']['Tables']['ragazzi']['Update'],
          currentYear
        )
        if (rollbackError) rollbackErrors.push(rollbackError.message)
        else setRagazzi(prev => prev.map(item => item.id === ragazzo.id ? { ...item, quota_censimento: false } : item))
      }
      router.refresh()
      const rollbackMessage = rollbackErrors.length
        ? ` Ripristino incompleto: ${rollbackErrors.join('; ')}`
        : ' Ho ripristinato le pendenze del salvataggio non completato.'
      toast.error(`Errore nel saldare: ${err.message}.${rollbackMessage}`, { id: `salda-${ragazzo.id}` })
    } finally {
      setLoadingBoyId(null)
    }
  }

  // Apertura Modal Gestisci Pagamenti
  const openGestisciModal = (ragazzo: Ragazzo) => {
    const debt = computeBoyDebt(ragazzo)
    setSelectedBoyForModal(ragazzo)
    setModalSelections({
      censimento: debt.censimentoDue,
      metodo: 'Contanti',
      months: [...debt.unpaidMonths],
      eventi: debt.unpaidEventDetails
        .map(e => e.eventoId)
        .filter((eventoId): eventoId is string => Boolean(eventoId))
    })
  }

  // Salvataggio Selettivo dal Modal Gestisci Pagamenti
  const handleSaveModalSelections = async () => {
    if (!selectedBoyForModal) return
    const r = selectedBoyForModal
    const normYear = normalizeAnnoScout(currentYear)
    const previousQuote = quote.find(item =>
      item.ragazzo_id === r.id && normalizeAnnoScout(item.anno_scout) === normYear
    )
    const wasCensusPaid = r.quota_censimento === true
    let previousCensusMovement: { metodo: string | null; data: string | null } | null = null
    const previousMonthlyMethods = new Map<string | null, string | null>()
    let censusChangeAttempted = false
    let monthlyChangeAttempted = false
    let savedQuoteId: string | null = previousQuote?.id || null
    const attemptedEventIds: string[] = []
    setLoadingBoyId(r.id)
    toast.loading(`Aggiornamento pagamenti di ${r.nome}...`, { id: `save-modal-${r.id}` })

    try {
      const debtInfo = computeBoyDebt(r)
      const dueEventIds = debtInfo.unpaidEventDetails
        .map(event => event.eventoId)
        .filter((eventoId): eventoId is string => Boolean(eventoId))
      const scoutParticipations = partecipazioni.filter(part =>
        part.ragazzo_id === r.id && Boolean(part.evento_id)
      )
      const eventIdsToSettle = getEventIdsToSettle(
        scoutParticipations,
        dueEventIds,
        modalSelections.eventi
      )

      // Censimento: il metodo viene scritto solo quando il pagamento passa da
      // non pagato a pagato. Un semplice salvataggio non deve sovrascrivere il metodo storico.
      const censusPaid = !modalSelections.censimento
      if (censusPaid !== wasCensusPaid) {
        const { data: previousMovement, error: previousMovementError } = await supabase
          .from('registro_spese')
          .select('metodo, data')
          .eq('ragazzo_id', r.id)
          .eq('riferimento_censimento_anno', normYear)
          .maybeSingle()
        if (previousMovementError) throw previousMovementError
        previousCensusMovement = previousMovement
        censusChangeAttempted = true
        const storedCensusMethod = previousCensusMovement?.metodo
        const censusMethod: 'Contanti' | 'Bonifico' | 'Carta' =
          storedCensusMethod === 'Contanti' || storedCensusMethod === 'Bonifico' || storedCensusMethod === 'Carta'
            ? storedCensusMethod
            : modalSelections.metodo
        const { error: censusError } = await annualBoyUpdate(
          r.id,
          { quota_censimento: censusPaid } as Database['public']['Tables']['ragazzi']['Update'],
          currentYear,
          censusPaid ? { method: censusMethod } : undefined
        )
        if (censusError) throw censusError
        setRagazzi(prev => prev.map(item => item.id === r.id ? { ...item, quota_censimento: censusPaid } : item))
      }

      // Quote Mensili: conserva i metodi già registrati e applica quello scelto
      // solo alle mensilità che vengono saldate in questa operazione.
      const monthUpdatePayload: Record<string, boolean> = {}
      const monthChanges = activeMonths.filter(month => {
        const shouldBePaid = !modalSelections.months.includes(month)
        return (previousQuote?.[month] === true) !== shouldBePaid
      })
      activeMonths.forEach(month => {
        monthUpdatePayload[month] = !modalSelections.months.includes(month)
      })

      if (previousQuote?.id && monthChanges.length > 0) {
        const { data: previousMovements, error: previousMovementsError } = await supabase
          .from('registro_spese')
          .select('riferimento_quota, metodo')
          .eq('quota_mensile_id', previousQuote.id)
          .in('riferimento_quota', activeMonths)
        if (previousMovementsError) throw previousMovementsError
        for (const movement of previousMovements || []) {
          previousMonthlyMethods.set(movement.riferimento_quota, movement.metodo)
        }
      }

      if (monthChanges.length > 0) {
        monthlyChangeAttempted = true
        const { data: savedQuote, error: quoteError } = await supabase
          .from('quote_mensili')
          .upsert(
            { ragazzo_id: r.id, anno_scout: normYear, ...monthUpdatePayload },
            { onConflict: 'ragazzo_id,anno_scout' }
          )
          .select('*')
          .single()

        if (quoteError || !savedQuote) throw quoteError || new Error('Quota mensile non salvata')
        savedQuoteId = savedQuote.id

        for (const month of monthChanges) {
          const shouldBePaid = !modalSelections.months.includes(month)
          await syncQuotaMovement(
            r,
            savedQuote.id,
            month,
            shouldBePaid,
            shouldBePaid ? previousMonthlyMethods.get(month) || modalSelections.metodo : undefined
          )
        }

        setQuote(prev => [
          ...prev.filter(q => !(q.ragazzo_id === r.id && normalizeAnnoScout(q.anno_scout) === normYear)),
          savedQuote,
        ])
      }

      // Salda soltanto le pendenze evento effettive; registra gli ID tentati
      // per poter annullare eventuali salvataggi parziali.
      for (const eventoId of eventIdsToSettle) {
        attemptedEventIds.push(eventoId)
        const savedMethod = scoutParticipations.find(part => part.evento_id === eventoId)?.metodo_pagamento
        await syncEventoPagamento(r.id, eventoId, true, savedMethod || modalSelections.metodo)
      }

      router.refresh()
      toast.success(`Pagamenti aggiornati per ${r.nome}!`, { id: `save-modal-${r.id}` })
      setSelectedBoyForModal(null)
    } catch (err: any) {
      const rollbackErrors: string[] = []
      for (const eventoId of attemptedEventIds) {
        try {
          await syncEventoPagamento(r.id, eventoId, false)
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError instanceof Error ? rollbackError.message : `Evento ${eventoId}`)
        }
      }

      if (monthlyChangeAttempted) {
        let quotaId = savedQuoteId
        if (!quotaId) {
          const { data: currentQuote, error: findQuoteError } = await supabase
            .from('quote_mensili')
            .select('id')
            .eq('ragazzo_id', r.id)
            .eq('anno_scout', normYear)
            .maybeSingle()
          if (findQuoteError) rollbackErrors.push(findQuoteError.message)
          quotaId = currentQuote?.id || null
        }
        if (quotaId) {
          const rollbackPayload = Object.fromEntries(
            activeMonths.map(month => [month, previousQuote?.[month] === true])
          ) as Database['public']['Tables']['quote_mensili']['Update']
          const { error: rollbackError } = await supabase.from('quote_mensili').update(rollbackPayload).eq('id', quotaId)
          if (rollbackError) {
            rollbackErrors.push(rollbackError.message)
          } else {
            for (const month of activeMonths) {
              const wasPaid = previousQuote?.[month] === true
              try {
                await syncQuotaMovement(
                  r,
                  quotaId,
                  month,
                  wasPaid,
                  wasPaid ? previousMonthlyMethods.get(month) ?? undefined : undefined
                )
              } catch (movementRollbackError) {
                rollbackErrors.push(movementRollbackError instanceof Error ? movementRollbackError.message : `Quota ${month}`)
              }
            }
          }
        }
      }

      if (censusChangeAttempted) {
        const previousCensusMethod = previousCensusMovement?.metodo
        const restoredCensusMethod = previousCensusMethod === 'Contanti'
          || previousCensusMethod === 'Bonifico'
          || previousCensusMethod === 'Carta'
          ? previousCensusMethod
          : undefined
        const { error: censusRollbackError } = await annualBoyUpdate(
          r.id,
          { quota_censimento: wasCensusPaid } as Database['public']['Tables']['ragazzi']['Update'],
          currentYear,
          wasCensusPaid ? {
            method: restoredCensusMethod,
            date: previousCensusMovement?.data || undefined
          } : undefined
        )
        if (censusRollbackError) rollbackErrors.push(censusRollbackError.message)
        else setRagazzi(prev => prev.map(item => item.id === r.id ? { ...item, quota_censimento: wasCensusPaid } : item))
      }

      router.refresh()
      setSelectedBoyForModal(null)
      const rollbackMessage = rollbackErrors.length
        ? ` Ripristino incompleto: ${rollbackErrors.join('; ')}`
        : ' Ho annullato le modifiche parziali e ripristinato le pendenze.'
      toast.error(`Errore: ${err.message}.${rollbackMessage}`, { id: `save-modal-${r.id}` })
    } finally {
      setLoadingBoyId(null)
    }
  }

  // Raggruppamento per Squadriglia
  const ragazziFiltrati = ragazzi.filter(r => {
    const fullName = `${r.nome} ${r.cognome}`.toLowerCase()
    const matchesSearch = fullName.includes(searchTerm.toLowerCase())
    const matchesPattuglia = filterPattuglia === 'TUTTE' || (r.pattuglia || '').trim().toLocaleLowerCase('it-IT') === filterPattuglia.trim().toLocaleLowerCase('it-IT')
    return matchesSearch && matchesPattuglia
  })

  // Lista dinamica delle squadriglie
  const squadriglieNomi = Array.from(new Set(ragazzi.map(r => r.pattuglia).filter(Boolean))) as string[]

  return (
    <div className="mx-auto w-full max-w-7xl bg-slate-50/60 text-slate-900 space-y-4 font-sans">
      {/* Top Header & Controlli */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-primary">Salda Ora</h1>
          <p className="text-sm text-slate-600">Gestisci rapidamente le pendenze di ogni esploratore e salda in 1-tap</p>
        </div>

        {/* Toolbar Cerca & Filtri */}
        <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto lg:flex-wrap">
          <div className="relative">
            <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
            <Input 
              placeholder="Cerca esploratore..." 
              value={searchTerm} 
              onChange={e => setSearchTerm(e.target.value)} 
              className="min-h-11 text-base pl-9 w-full lg:w-56 bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-lg focus:border-primary"
            />
          </div>

          <Select value={filterPattuglia} onValueChange={(v) => setFilterPattuglia(v || 'TUTTE')}>
            <SelectTrigger className="min-h-11 text-base w-full lg:w-48 bg-white border-slate-200 text-slate-900 rounded-lg">
              <SelectValue placeholder="Tutte le Squadriglie" />
            </SelectTrigger>
            <SelectContent className="bg-white border-slate-200 text-slate-900">
              <SelectItem value="TUTTE" className="text-xs">Tutte le Squadriglie</SelectItem>
              {squadriglieNomi.map(sq => (
                <SelectItem key={sq} value={sq} className="text-xs">{sq}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Lista Squadriglie con Card Esploratori */}
      <div className="space-y-4">
        {(filterPattuglia === 'TUTTE' ? squadriglieNomi : [filterPattuglia]).map(sqNome => {
          const membriSquadriglia = ragazziFiltrati.filter(r => r.pattuglia === sqNome)
          if (membriSquadriglia.length === 0) return null

          return (
            <div key={sqNome} className="space-y-3">
              {/* Intestazione Squadriglia (es. CORMORANI - 5 membri) */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 px-3 py-2.5 rounded-lg border border-blue-100">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-primary">{sqNome}</h2>
                </div>
                <Badge className="bg-white text-slate-600 border-slate-200 text-xs font-semibold px-2.5">
                  {membriSquadriglia.length} membri
                </Badge>
              </div>

              {/* Grid Card Esploratori */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {membriSquadriglia.map(ragazzo => {
                  const debt = computeBoyDebt(ragazzo)
                  const hasDebt = debt.totalDebt > 0
                  const isBoyLoading = loadingBoyId === ragazzo.id

                  const initials = `${ragazzo.nome[0] || ''}${ragazzo.cognome[0] || ''}`.toUpperCase()

                  return (
                    <div 
                      key={ragazzo.id} 
                      className={cn(
                        "rounded-xl p-3 md:p-4 transition-colors border shadow-sm space-y-3 flex flex-col justify-between",
                        hasDebt 
                          ? "bg-white text-slate-900 border-slate-200" 
                          : "bg-white/95 text-slate-900 border-slate-200 opacity-90"
                      )}
                    >
                      {/* Top Bar Card: Avatar, Nome, Importo */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {/* Circle Avatar */}
                          <div className={cn(
                            "h-9 w-9 rounded-full flex items-center justify-center font-bold text-white text-xs shrink-0",
                            hasDebt ? "bg-rose-500" : "bg-emerald-600"
                          )}>
                            {initials}
                          </div>

                          <div>
                            <h3 className="font-extrabold text-base text-slate-900 leading-snug">
                              {ragazzo.nome} {ragazzo.cognome}
                            </h3>
                            <p className="text-xs font-semibold text-slate-500">
                              {hasDebt ? `${debt.pendenzeCount} pendenze` : '0 pendenze'}
                            </p>
                          </div>
                        </div>

                        {/* Top Right Debt Badge */}
                        <div className="text-right">
                          <span className={cn(
                            "text-lg font-black tabular-nums block leading-none",
                            hasDebt ? "text-rose-600" : "text-emerald-600"
                          )}>
                            €{debt.totalDebt.toFixed(2)}
                          </span>
                          <span className={cn(
                            "text-[10px] font-bold uppercase tracking-wider block mt-1",
                            hasDebt ? "text-rose-500" : "text-emerald-600"
                          )}>
                            {hasDebt ? 'Da pagare' : 'In regola'}
                          </span>
                        </div>
                      </div>

                      {/* Dettaglio Pendenze (Eventi, Quote, Censimento) */}
                      {hasDebt && (
                        <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs text-slate-600">
                          {debt.unpaidEventDetails.length > 0 && (
                            <div className="flex items-center justify-between text-slate-700">
                              <span className="flex items-center gap-1.5 font-medium">
                                <Calendar className="h-3.5 w-3.5 text-blue-600" /> Eventi:
                              </span>
                              <span className="font-bold tabular-nums">€{debt.eventiDebt.toFixed(2)}</span>
                            </div>
                          )}

                          {debt.unpaidMonths.length > 0 && (
                            <div className="flex items-center justify-between text-slate-700">
                              <span className="flex items-center gap-1.5 font-medium">
                                <CreditCard className="h-3.5 w-3.5 text-emerald-600" /> Quote ({debt.unpaidMonths.length} mesi):
                              </span>
                              <span className="font-bold tabular-nums">€{debt.quoteDebt.toFixed(2)}</span>
                            </div>
                          )}

                          {debt.censimentoDue && (
                            <div className="flex items-center justify-between text-slate-700">
                              <span className="flex items-center gap-1.5 font-medium">
                                <Shield className="h-3.5 w-3.5 text-amber-600" /> Censimento:
                              </span>
                              <span className="font-bold tabular-nums">€{debt.censimentoCost.toFixed(2)}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Pulsanti Azione Tattili */}
                      <div className="pt-2 grid grid-cols-1 gap-2">
                        {hasDebt ? (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openGestisciModal(ragazzo)}
                              className="w-full min-h-11 text-sm font-bold text-sky-600 border-sky-300 hover:bg-sky-50 rounded-xl gap-1.5"
                            >
                              <CreditCard className="h-4 w-4 text-sky-600" /> Gestisci Pagamenti
                            </Button>

                            <Button
                              size="sm"
                              disabled={isBoyLoading}
                              onClick={() => handleSaldaTutto(ragazzo)}
                              className="w-full min-h-11 text-sm font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm gap-1.5 transition-colors"
                            >
                              {isBoyLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <CheckCircle2 className="h-4 w-4" /> Salda Tutto
                                </>
                              )}
                            </Button>
                          </>
                        ) : (
                          <div className="w-full py-2 bg-emerald-50 text-emerald-700 rounded-xl text-center text-xs font-bold border border-emerald-200 flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Esploratore in Regola
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal / Bottom-Sheet Gestisci Pagamenti Puntuali */}
      {selectedBoyForModal && (
        <Dialog open={!!selectedBoyForModal} onOpenChange={(open) => !open && setSelectedBoyForModal(null)}>
          <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto bg-white text-slate-900 rounded-xl p-4 md:p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-sky-600" /> Gestisci Pendenze per {selectedBoyForModal.nome} {selectedBoyForModal.cognome}
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 py-3">
              <div className="mb-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <label className="text-xs font-bold text-slate-800">Metodo di pagamento</label>
                <Select value={modalSelections.metodo} onValueChange={(value) => setModalSelections(prev => ({ ...prev, metodo: (value as 'Contanti' | 'Bonifico') || 'Contanti' }))}>
                  <SelectTrigger className="min-h-11 text-base"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Contanti">Contanti</SelectItem>
                    <SelectItem value="Bonifico">Carta / Bonifico</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              
              {/* Sezione Censimento */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <label className="flex min-h-11 items-center gap-2 text-sm font-bold text-slate-800 cursor-pointer">
                  <Checkbox 
                    checked={modalSelections.censimento} 
                    onCheckedChange={(c) => setModalSelections(prev => ({ ...prev, censimento: c === true }))}
                  />
                  <span>Censimento Annuale (€{selectedBoyForModal.importo_censimento ?? quotaCensimentoStandard})</span>
                </label>
              </div>

              {/* Sezione Mesi Non Saldati */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="text-xs font-bold text-slate-800 block">Quote Mensili Arretrate (€{selectedBoyForModal ? computeBoyDebt(selectedBoyForModal).monthlyQuotaAmount : quotaMensileStandard}/mese)</span>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {activeMonths.map(m => {
                    const isUnpaid = modalSelections.months.includes(m)
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setModalSelections(prev => ({
                            ...prev,
                            months: isUnpaid ? prev.months.filter(x => x !== m) : [...prev.months, m]
                          }))
                        }}
                        className={cn(
                          "min-h-11 px-2 py-1.5 rounded-lg text-xs font-bold border transition-colors",
                          isUnpaid 
                            ? "bg-rose-100 text-rose-800 border-rose-300" 
                            : "bg-emerald-100 text-emerald-800 border-emerald-300"
                        )}
                      >
                        {MONTH_LABELS[m]} {isUnpaid ? '❌' : '✓'}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Sezione Eventi */}
              {eventi.length > 0 && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <span className="text-xs font-bold text-slate-800 block">Uscite ed Eventi Reparto</span>
                  <div className="space-y-1.5 pt-1">
                    {eventi.map(ev => {
                      const isUnpaid = modalSelections.eventi.includes(ev.id)
                      return (
                        <label key={ev.id} className="flex min-h-11 items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 text-xs cursor-pointer">
                          <div className="flex items-center gap-2">
                            <Checkbox 
                              checked={isUnpaid}
                              onCheckedChange={(c) => {
                                setModalSelections(prev => ({
                                  ...prev,
                                  eventi: c === true ? [...prev.eventi, ev.id] : prev.eventi.filter(x => x !== ev.id)
                                }))
                              }}
                            />
                            <span className="font-semibold text-slate-800">{ev.nome_evento}</span>
                          </div>
                          <span className="font-bold text-blue-600">€{ev.quota_standard}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedBoyForModal(null)} className="min-h-11 text-sm rounded-lg">
                Annulla
              </Button>
              <Button size="sm" onClick={handleSaveModalSelections} className="min-h-11 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl">
                Salva Modifiche
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
