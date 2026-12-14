'use client'
import { dateInWorkingYear } from '@/lib/utils/workingYear'

import { useState, useEffect } from 'react'
import { Database } from '@/types/database.types'
import { createBrowserClient } from '@supabase/ssr'
import { toCanonicalMetodo } from '@/lib/utils/payment'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { TableRow, TableCell } from '@/components/ui/table'
import { Settings2, Plus, Pencil, Trash2, CheckCheck, XCircle, CheckCircle2, Wallet } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { loadAnnualDocuments, saveAnnualDocument, deleteAnnualDocument } from '@/lib/annualDocuments'
import type { ArchivedAnnualDocument } from '@/lib/annualDocumentsModel'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useRouter } from 'next/navigation'

import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'

type Evento = Database['public']['Tables']['eventi']['Row']
type Ragazzo = Database['public']['Tables']['ragazzi']['Row']
type Partecipazione = Database['public']['Tables']['partecipazioni_eventi']['Row']

export default function UsciteClient({ 
  initialEventi, 
  ragazzi: initialRagazzi, 
  initialPartecipazioni,
  currentYear,
}: { 
  initialEventi: Evento[],
  ragazzi: Ragazzo[],
  initialPartecipazioni: Partecipazione[],
  currentYear: string,
}) {
  const router = useRouter()
  const [eventi, setEventi] = useState<Evento[]>(initialEventi)
  const [ragazzi] = useState<Ragazzo[]>(initialRagazzi)
  const [partecipazioni, setPartecipazioni] = useState<Partecipazione[]>(initialPartecipazioni)
  const [filtroPattuglia, setFiltroPattuglia] = useState<string>('Tutte')
  const [isBulkLoading, setIsBulkLoading] = useState(false)
  const [archivedReceipts, setArchivedReceipts] = useState<ArchivedAnnualDocument[]>([])
  const [receiptTarget, setReceiptTarget] = useState<{ boy: Ragazzo; event: Evento; amount: string; method: 'Contanti' | 'Bonifico' } | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [savingReceipt, setSavingReceipt] = useState(false)
  
  const [isEventiOpen, setIsEventiOpen] = useState(false)
  const [editingEvento, setEditingEvento] = useState<Evento | null>(null)
  const [formData, setFormData] = useState({
    nome_evento: '',
    quota_standard: '',
    tipo_evento: 'CI',
    data_inizio: '',
    metodo_pagamento: 'Contanti'
  })

  const supabase = createClient()

  useEffect(() => {
    let active = true
    loadAnnualDocuments(currentYear).then(data => { if (active) setArchivedReceipts(data.archivedFiles) }).catch(error => console.error('Ricevute eventi non caricate:', error))
    return () => { active = false }
  }, [currentYear])

  const hasEventReceipt = (boyId: string, event: Evento) => archivedReceipts.some(file => file.ragazzo_id === boyId && file.evento_id === event.id && file.tipo_documento === `ricevuta_pagamento_${(event.tipo_evento || '').toLowerCase()}`)

  const confirmEventReceiptAndPay = async () => {
    if (!receiptTarget || !receiptFile) { toast.error('Carica la ricevuta del pagamento'); return }
    const amount = Number(receiptTarget.amount)
    if (!Number.isFinite(amount) || amount < 0) { toast.error('Inserisci una quota valida'); return }
    if (!receiptFile.size || receiptFile.size > 10 * 1024 * 1024) { toast.error('La ricevuta deve avere una dimensione massima di 10 MB'); return }
    setSavingReceipt(true)
    let uploadedPath: string | null = null
    let metadataSaved = false
    try {
      const extension = receiptFile.name.split('.').pop()?.toLowerCase() || ''
      const mimeByExtension: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif' }
      const mimeType = mimeByExtension[extension]
      if (!mimeType) throw new Error('Formato non supportato: scegli un PDF o un’immagine')
      const uploadUrlResponse = await fetch('/api/documenti-annuali/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: currentYear, boyId: receiptTarget.boy.id, fileName: receiptFile.name, mimeType, size: receiptFile.size })
      })
      const uploadUrlResult = await uploadUrlResponse.json()
      if (!uploadUrlResponse.ok) throw new Error(uploadUrlResult.error || 'Impossibile preparare il caricamento')
      uploadedPath = uploadUrlResult.path
      const { error: storageUploadError } = await supabase.storage.from('documenti-annuali').uploadToSignedUrl(
        uploadUrlResult.path, uploadUrlResult.token, receiptFile, { contentType: mimeType, upsert: false }
      )
      if (storageUploadError) throw storageUploadError

      const type = (receiptTarget.event.tipo_evento || '').toUpperCase() as 'CI' | 'CE'
      const item: ArchivedAnnualDocument = {
        id: `camp-${receiptTarget.event.id}-${receiptTarget.boy.id}`,
        ragazzo_id: receiptTarget.boy.id, ragazzo_nome: `${receiptTarget.boy.nome} ${receiptTarget.boy.cognome}`,
        titolo_documento: `Ricevuta ${type === 'CI' ? 'Campo Invernale' : 'Campo Estivo'} - ${receiptTarget.event.nome_evento}`,
        tipo_documento: `ricevuta_pagamento_${type.toLowerCase()}`,
        file_name: receiptFile.name, file_url: `storage://documenti-annuali/${uploadedPath}`, mime_type: mimeType,
        created_at: new Date().toISOString(), evento_id: receiptTarget.event.id,
        tipo_evento: type, importo_pagato: amount, metodo_pagamento: receiptTarget.method
      }
      await saveAnnualDocument(currentYear, 'file', item)
      metadataSaved = true

      try {
        const response = await fetch('/api/uscite/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ragazziIds: [receiptTarget.boy.id], eventoId: receiptTarget.event.id, riscosso: true, metodoPagamento: receiptTarget.method, quotaDovuta: amount, aggiornaMetodoEvento: false }) })
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.error || 'Pagamento non registrato in Cassa')
        const updated = result.updatedPartecipazioni?.[0] as Partecipazione | undefined
        if (updated) setPartecipazioni(prev => [...prev.filter(p => !(p.ragazzo_id === updated.ragazzo_id && p.evento_id === updated.evento_id)), updated])
      } catch (syncError) {
        // Keep the receipt: a lost response can happen after the payment transaction committed.
        // Removing the document here could erase evidence for a payment that actually succeeded.
        console.error('Ricevuta archiviata; verifica la sincronizzazione del pagamento:', syncError)
        throw new Error('Ricevuta archiviata, ma non è stato possibile confermare la sincronizzazione del pagamento. Verifica la quota prima di riprovare.')
      }

      setArchivedReceipts(prev => [item, ...prev.filter(file => file.id !== item.id)])
      toast.success('Ricevuta archiviata e pagamento registrato nella Cassa Reparto')
      setReceiptTarget(null); setReceiptFile(null)
      router.refresh()
    } catch (error) {
      if (uploadedPath && !metadataSaved) {
        await fetch('/api/documenti-annuali/upload-url', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ year: currentYear, boyId: receiptTarget.boy.id, path: uploadedPath })
        }).catch(() => undefined)
      }
      toast.error(error instanceof Error ? error.message : 'Impossibile completare il pagamento')
    } finally { setSavingReceipt(false) }
  }

  // Subiscrizione Supabase Realtime in tempo reale per Eventi e Partecipazioni
  useEffect(() => {
    const channel = supabase
      .channel('uscite_realtime_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'partecipazioni_eventi' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const updated = payload.new as Partecipazione
            setPartecipazioni(prev => {
              const filtered = prev.filter(p => !(p.ragazzo_id === updated.ragazzo_id && p.evento_id === updated.evento_id))
              return [...filtered, updated]
            })
          } else if (payload.eventType === 'DELETE') {
            const deleted = payload.old as Partecipazione
            setPartecipazioni(prev => prev.filter(p => p.id !== deleted.id))
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'eventi' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newEv = payload.new as Evento
            if (!dateInWorkingYear(newEv.data_inizio, currentYear)) return
            setEventi(prev => prev.some(e => e.id === newEv.id) ? prev : [...prev, newEv])
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Evento
            setEventi(prev => [...prev.filter(e => e.id !== updated.id), ...(dateInWorkingYear(updated.data_inizio, currentYear) ? [updated] : [])])
          } else if (payload.eventType === 'DELETE') {
            const deleted = payload.old as Evento
            setEventi(prev => prev.filter(e => e.id !== deleted.id))
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, currentYear])

  // Helper per l'upsert sicuro su registro_spese
  const upsertSpesaCassaDB = async (payload: {
    importo: number,
    metodo?: string | null,
    voce_spesa: string,
    tipo_movimento?: string,
    data?: string,
    ragazzo_id?: string | null,
    partecipazione_evento_id?: string | null,
    note?: string | null
  }, existingId?: string | null) => {
    const safeMetodo = toCanonicalMetodo(payload.metodo, 'Bonifico')
    const dateStr = payload.data || new Date().toISOString().split('T')[0]

    const spesaObj = {
      importo: payload.importo,
      metodo: safeMetodo,
      voce_spesa: payload.voce_spesa,
      tipo_movimento: payload.tipo_movimento || 'ENTRATA',
      data: dateStr,
      ragazzo_id: payload.ragazzo_id || null,
      partecipazione_evento_id: payload.partecipazione_evento_id || null,
      note: payload.note || null
    }

    let res
    let targetId = existingId
    if (targetId) {
      const { data: checkExist } = await supabase.from('registro_spese').select('id').eq('id', targetId).maybeSingle()
      if (!checkExist?.id) targetId = null
    }

    if (targetId) {
      res = await supabase.from('registro_spese').update(spesaObj).eq('id', targetId).select('id')
    } else {
      res = await supabase.from('registro_spese').insert(spesaObj).select('id')
    }

    // Fallback 1: UPPERCASE ('BONIFICO', 'CONTANTI', 'CARTA')
    if (res.error && (res.error.code === '23514' || res.error.message?.includes('metodo'))) {
      spesaObj.metodo = safeMetodo.toUpperCase() as unknown as 'Contanti' | 'Bonifico' | 'Carta'
      if (targetId) {
        res = await supabase.from('registro_spese').update(spesaObj).eq('id', targetId).select('id')
      } else {
        res = await supabase.from('registro_spese').insert(spesaObj).select('id')
      }
    }

    // Fallback 2: lowercase ('bonifico', 'contanti', 'carta')
    if (res.error && (res.error.code === '23514' || res.error.message?.includes('metodo'))) {
      spesaObj.metodo = safeMetodo.toLowerCase() as unknown as 'Contanti' | 'Bonifico' | 'Carta'
      if (targetId) {
        res = await supabase.from('registro_spese').update(spesaObj).eq('id', targetId).select('id')
      } else {
        res = await supabase.from('registro_spese').insert(spesaObj).select('id')
      }
    }

    // Fallback 3: null
    if (res.error && (res.error.code === '23514' || res.error.message?.includes('metodo'))) {
      spesaObj.metodo = null as unknown as 'Contanti' | 'Bonifico' | 'Carta'
      if (targetId) {
        res = await supabase.from('registro_spese').update(spesaObj).eq('id', targetId).select('id')
      } else {
        res = await supabase.from('registro_spese').insert(spesaObj).select('id')
      }
    }

    if (res.error) {
      console.error("Errore inserimento in cassa:", res.error.message || res.error.details || res.error.code)
    }
  }

  // Helper per aggiornare in modo atomico e coerente il metodo di pagamento di un evento in Cassa, Partecipazioni ed Evento
  const updateRegistroSpeseMetodoPerEvento = async (eventoId: string, nomeEvento: string, metodo: string) => {
    const safeMetodo = toCanonicalMetodo(metodo, 'Bonifico')
    const errors: string[] = []

    const eventoRes = await supabase.from('eventi').update({ metodo_pagamento: safeMetodo }).eq('id', eventoId)
    if (eventoRes.error) errors.push('evento')

    const partsRes = await supabase.from('partecipazioni_eventi').select('id').eq('evento_id', eventoId)
    if (partsRes.error) errors.push('partecipazioni')
    const partIds = (partsRes.data || []).map(p => p.id)

    const partecipazioniRes = await supabase.from('partecipazioni_eventi').update({ metodo_pagamento: safeMetodo }).eq('evento_id', eventoId)
    if (partecipazioniRes.error) errors.push('partecipazioni')

    if (partIds.length > 0) {
      const res = await supabase.from('registro_spese').update({ metodo: safeMetodo }).in('partecipazione_evento_id', partIds)
      if (res.error) errors.push('registro spese')
    }

    if (nomeEvento) {
      const res = await supabase.from('registro_spese').update({ metodo: safeMetodo }).eq('voce_spesa', `Evento: ${nomeEvento}`)
      if (res.error) errors.push('registro spese evento')
    }

    if (errors.length > 0) {
      toast.error(`Aggiornamento incompleto: ${Array.from(new Set(errors)).join(', ')}`)
      return false
    }

    setPartecipazioni(prev => prev.map(p => p.evento_id === eventoId ? { ...p, metodo_pagamento: safeMetodo } : p))
    setEventi(prev => prev.map(e => e.id === eventoId ? { ...e, metodo_pagamento: safeMetodo } : e))
    toast.success('Metodo di pagamento aggiornato')
    return true
  }

  const updatePartecipazione = async (ragazzoId: string, eventoId: string, field: keyof Partecipazione, value: string | boolean | number | null) => {
    const existing = partecipazioni.find(p => p.ragazzo_id === ragazzoId && p.evento_id === eventoId)
    const evento = eventi.find(e => e.id === eventoId)
    if (field === 'riscosso' && value === true && evento && ['CI', 'CE'].includes((evento.tipo_evento || '').toUpperCase()) && !hasEventReceipt(ragazzoId, evento)) {
      const boy = ragazzi.find(item => item.id === ragazzoId)
      if (!boy) return
      setReceiptTarget({ boy, event: evento, amount: String(existing?.quota_dovuta ?? evento.quota_standard ?? 0), method: toCanonicalMetodo(existing?.metodo_pagamento || evento.metodo_pagamento) === 'Contanti' ? 'Contanti' : 'Bonifico' })
      setReceiptFile(null)
      return
    }
    
    const newStato = field === 'stato_presenza' ? (value as string) : (existing?.stato_presenza || 'Assente')
    const newRiscosso = field === 'riscosso' ? (value as boolean) : (existing?.riscosso || false)
    const savedReceipt = archivedReceipts.find(file => file.ragazzo_id === ragazzoId && file.evento_id === eventoId)
    const newMetodo = field === 'metodo_pagamento' ? toCanonicalMetodo(value as string) : (field === 'riscosso' && value === true && savedReceipt?.metodo_pagamento ? savedReceipt.metodo_pagamento : toCanonicalMetodo(existing?.metodo_pagamento || evento?.metodo_pagamento))
    const newQuota = field === 'quota_dovuta' ? (value as number | null) : (field === 'riscosso' && value === true && savedReceipt?.importo_pagato != null ? savedReceipt.importo_pagato : (existing?.quota_dovuta ?? null))

    const payloadState: Partecipazione = {
      id: existing?.id || 'temp-' + ragazzoId + '-' + eventoId,
      ragazzo_id: ragazzoId,
      evento_id: eventoId,
      stato_presenza: newStato,
      riscosso: newRiscosso,
      metodo_pagamento: newMetodo,
      quota_dovuta: newQuota,
      scheda_medica_consegnata: existing?.scheda_medica_consegnata || false
    }

    // Optimistic update immediato per reattività UI in tempo reale
    setPartecipazioni((prev) => {
      const filtered = prev.filter(p => !(p.ragazzo_id === ragazzoId && p.evento_id === eventoId))
      return [...filtered, payloadState]
    })

    try {
      const res = await fetch('/api/uscite/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ragazziIds: [ragazzoId],
          eventoId,
          statoPresenza: field === 'stato_presenza' ? (value as string) : undefined,
          riscosso: field === 'riscosso' ? (value as boolean) : undefined,
          metodoPagamento: field === 'metodo_pagamento' ? (value as string) : (field === 'riscosso' && value === true && savedReceipt?.metodo_pagamento ? savedReceipt.metodo_pagamento : undefined),
          quotaDovuta: field === 'quota_dovuta' ? (value as number | null) : (field === 'riscosso' && value === true && savedReceipt?.importo_pagato != null ? savedReceipt.importo_pagato : undefined),
          aggiornaMetodoEvento: (field === 'riscosso' && value === true) || field === 'metodo_pagamento' ? false : undefined
        })
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Salvataggio partecipazione non riuscito')
      }
      const serverPart = data.updatedPartecipazioni?.[0] as Partecipazione | undefined
      if (!serverPart) throw new Error('Il server non ha confermato il salvataggio')
      setPartecipazioni(prev => prev.map(p => p.ragazzo_id === ragazzoId && p.evento_id === eventoId ? serverPart : p))
      if (data.updatedEventoMetodo) {
        setEventi(prev => prev.map(e => e.id === eventoId ? { ...e, metodo_pagamento: data.updatedEventoMetodo } : e))
      }
    } catch (e) {
      const { data: latest, error: reloadError } = await supabase
        .from('partecipazioni_eventi')
        .select('*')
        .eq('ragazzo_id', ragazzoId)
        .eq('evento_id', eventoId)
        .maybeSingle()
      setPartecipazioni(prev => {
        const filtered = prev.filter(p => !(p.ragazzo_id === ragazzoId && p.evento_id === eventoId))
        if (latest) return [...filtered, latest]
        return !reloadError && !latest ? filtered : existing ? [...filtered, existing] : filtered
      })
      toast.error(e instanceof Error ? e.message : 'Errore durante il salvataggio della partecipazione')
    }
  }

  // --- AZIONI IN AGGREGATO PER PRESENZE, PAGAMENTI E METODO DI PAGAMENTO ---

  const bulkUpdatePartecipazioni = async ({
    ragazziIds,
    eventiIds,
    statoPresenza,
    riscosso,
    metodoPagamento
  }: {
    ragazziIds: string[],
    eventiIds: string[],
    statoPresenza?: 'Presente' | 'Assente' | 'Pendolare',
    riscosso?: boolean,
    metodoPagamento?: 'Contanti' | 'Bonifico'
  }) => {
    if (riscosso === true) {
      const needsReceipt = eventiIds.flatMap(eventId => {
        const event = eventi.find(item => item.id === eventId)
        if (!event || !['CI', 'CE'].includes((event.tipo_evento || '').toUpperCase())) return []
        return ragazziIds.filter(boyId => !hasEventReceipt(boyId, event)).map(boyId => `${boyId}-${event.nome_evento}`)
      })
      if (needsReceipt.length) { toast.error('Per registrare i pagamenti CI/CE carica prima la ricevuta per ogni ragazzo dalla sua casella.'); return }
    }
    setIsBulkLoading(true)
    const previousParticipazioni = partecipazioni
    const previousEventi = eventi
    const completedEventIds: string[] = []

    // 1. Optimistic Update nella UI in tempo reale
    setPartecipazioni(prev => {
      const next = [...prev]
      for (const rId of ragazziIds) {
        for (const eId of eventiIds) {
          const idx = next.findIndex(p => p.ragazzo_id === rId && p.evento_id === eId)
          const ev = eventi.find(e => e.id === eId)
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              ...(statoPresenza !== undefined && { stato_presenza: statoPresenza }),
              ...(riscosso !== undefined && { riscosso }),
              ...(metodoPagamento !== undefined && { metodo_pagamento: metodoPagamento || toCanonicalMetodo(ev?.metodo_pagamento) })
            }
          } else {
            next.push({
              id: 'temp-' + rId + '-' + eId,
              ragazzo_id: rId,
              evento_id: eId,
              stato_presenza: statoPresenza || 'Assente',
              riscosso: riscosso || false,
              metodo_pagamento: metodoPagamento || toCanonicalMetodo(ev?.metodo_pagamento),
              quota_dovuta: null,
              scheda_medica_consegnata: false
            })
          }
        }
      }
      return next
    })

    if (metodoPagamento !== undefined) {
      setEventi(prev => prev.map(e => eventiIds.includes(e.id) ? { ...e, metodo_pagamento: metodoPagamento } : e))
    }

    // 2. Chiamata server atomica per ogni evento
    try {
      for (const eId of eventiIds) {
        const ev = eventi.find(e => e.id === eId)
        const res = await fetch('/api/uscite/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ragazziIds,
            eventoId: eId,
            statoPresenza,
            riscosso,
            ...(metodoPagamento !== undefined ? { metodoPagamento } : {}),
            ...(metodoPagamento !== undefined ? { aggiornaMetodoEvento: true } : {})
          })
        })

        const data = await res.json()
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Salvataggio evento ${ev?.nome_evento || eId} non riuscito`)
        }
        const updatedParts = data.updatedPartecipazioni as Partecipazione[] | undefined
        if (!updatedParts || updatedParts.length !== ragazziIds.length) {
          throw new Error(`Conferma incompleta per evento ${ev?.nome_evento || eId}`)
        }
        setPartecipazioni(prev => {
          const filtered = prev.filter(p => !(p.evento_id === eId && ragazziIds.includes(p.ragazzo_id || '')))
          return [...filtered, ...updatedParts]
        })
        if (data.updatedEventoMetodo) {
          setEventi(prev => prev.map(e => e.id === eId ? { ...e, metodo_pagamento: data.updatedEventoMetodo } : e))
        }
        completedEventIds.push(eId)
      }
    } catch (e) {
      const { data: latestParts, error: reloadPartsError } = await supabase
        .from('partecipazioni_eventi')
        .select('*')
        .in('evento_id', eventiIds)
        .in('ragazzo_id', ragazziIds)
      if (!reloadPartsError && latestParts) {
        setPartecipazioni(prev => {
          const restored = prev.filter(p => !(eventiIds.includes(p.evento_id || '') && ragazziIds.includes(p.ragazzo_id || '')))
          return [...restored, ...latestParts]
        })
      } else {
        setPartecipazioni(prev => {
          const incompleteIds = new Set(eventiIds.filter(id => !completedEventIds.includes(id)))
          const restored = prev.filter(p => !(incompleteIds.has(p.evento_id || '') && ragazziIds.includes(p.ragazzo_id || '')))
          const originals = previousParticipazioni.filter(p => incompleteIds.has(p.evento_id || '') && ragazziIds.includes(p.ragazzo_id || ''))
          return [...restored, ...originals]
        })
      }
      if (metodoPagamento !== undefined) {
        const { data: latestEvents, error: reloadEventsError } = await supabase
          .from('eventi')
          .select('*')
          .in('id', eventiIds)
        if (!reloadEventsError && latestEvents) {
          setEventi(prev => [...prev.filter(evento => !eventiIds.includes(evento.id)), ...latestEvents])
        } else {
          setEventi(prev => prev.map(evento => previousEventi.find(original => original.id === evento.id) || evento))
        }
      }
      const partial = completedEventIds.length
        ? `${completedEventIds.length} evento/i salvato/i. `
        : ''
      toast.error(`${partial}${e instanceof Error ? e.message : 'Errore durante il salvataggio multiplo'}`)
    } finally {
      setIsBulkLoading(false)
    }
  }

  const handleEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const nomeEvento = formData.nome_evento.trim()
    const quota = Number(formData.quota_standard)
    if (!nomeEvento) {
      toast.error('Inserisci il nome dell’evento')
      return
    }
    if (formData.quota_standard.trim() === '' || !Number.isFinite(quota) || quota < 0) {
      toast.error('Inserisci una quota valida (zero o maggiore)')
      return
    }
    if (!formData.data_inizio || !/^\d{4}-\d{2}-\d{2}$/.test(formData.data_inizio)) {
      toast.error('Seleziona la data dell’evento')
      return
    }

    const payload = {
      nome_evento: nomeEvento,
      quota_standard: quota,
      tipo_evento: formData.tipo_evento,
      data_inizio: formData.data_inizio,
      metodo_pagamento: formData.metodo_pagamento
    }

    if (editingEvento) {
      const { data, error } = await supabase.from('eventi').update(payload).eq('id', editingEvento.id).select().single()
      
      if (error) {
        toast.error("Errore modifica evento: " + error.message)
      }
      if (!error && data) {
        // Sincronizza subito la Cassa ed i record collegati in tempo reale per tutte le entrate di questo evento
        await updateRegistroSpeseMetodoPerEvento(editingEvento.id, formData.nome_evento, formData.metodo_pagamento)

        setEventi(eventi.map(ev => ev.id === editingEvento.id ? data : ev).filter(ev => dateInWorkingYear(ev.data_inizio, currentYear)))
        setEditingEvento(null)
        setFormData({ nome_evento: '', quota_standard: '', tipo_evento: 'CI', data_inizio: '', metodo_pagamento: 'Contanti' })
        router.refresh()
      }
    } else {
      const { data, error } = await supabase.from('eventi').insert(payload).select().single()
      
      if (error) {
        toast.error("Errore inserimento evento: " + error.message)
      }
      if (!error && data) {
        setEventi(prev => prev.some(ev => ev.id === data.id) ? prev : [...prev, data].filter(ev => dateInWorkingYear(ev.data_inizio, currentYear)))

        const { error: categoriaError } = await supabase.from('categorie_spesa').insert({
          nome: `Evento: ${data.nome_evento}`,
          tipo_movimento: 'ENTRATA'
        })
        if (categoriaError && categoriaError.code !== '23505') {
          console.error('Evento salvato, ma creazione categoria non riuscita:', categoriaError)
          toast.warning('Evento salvato, ma non è stato possibile creare la categoria di cassa: ' + categoriaError.message)
        } else {
          toast.success('Evento inserito correttamente')
        }

        setFormData({ nome_evento: '', quota_standard: '', tipo_evento: 'CI', data_inizio: '', metodo_pagamento: 'Contanti' })
        setEditingEvento(null)
        setIsEventiOpen(true)
        router.refresh() 
      }
    }
  }

  const deleteEvento = async (id: string) => {
    if (!confirm('Sei sicuro di voler eliminare questo evento? Tutti i dati di pagamento andranno persi.')) return
    
    const { data: eventParts, error: partsError } = await supabase.from('partecipazioni_eventi').select('id').eq('evento_id', id)
    if (partsError) {
      toast.error('Impossibile leggere le partecipazioni dell\'evento')
      return
    }
    if (eventParts && eventParts.length > 0) {
      const partIds = eventParts.map(p => p.id)
      const { error: expensesError } = await supabase.from('registro_spese').delete().in('partecipazione_evento_id', partIds)
      if (expensesError) {
        toast.error('Impossibile eliminare le spese collegate: evento non cancellato')
        return
      }
    }

    const { error: participationError } = await supabase.from('partecipazioni_eventi').delete().eq('evento_id', id)
    if (participationError) {
      toast.error('Impossibile eliminare le partecipazioni: evento non cancellato')
      return
    }

    const { error } = await supabase.from('eventi').delete().eq('id', id)
    if (error) {
      toast.error(error.message)
      return
    }

    setEventi(prev => prev.filter(e => e.id !== id))
    router.refresh()
    toast.success('Evento eliminato correttamente')
  }

  const pattuglie = Array.from(new Set(ragazzi.map(r => r.pattuglia).filter(Boolean)))
  const ragazziFiltrati = filtroPattuglia === 'Tutte' 
    ? ragazzi 
    : ragazzi.filter(r => r.pattuglia === filtroPattuglia)

  const visibleRagazziIds = ragazziFiltrati.map(r => r.id)
  const visibleEventiIds = eventi.map(e => e.id)

  return (
    <div className="space-y-4 flex flex-col">
      {/* Intestazione e Controlli Globali in Aggregato */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 bg-white p-3 sm:p-4 rounded-xl border">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Presenze e quote uscite</h1>
          <p className="text-xs text-muted-foreground">Gestisci presenze, quote e metodo di pagamento (con quote ridotte per Pendolari)</p>
        </div>

        {/* Toolbar Azioni in Aggregato */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={filtroPattuglia} onValueChange={(val) => setFiltroPattuglia(val || 'Tutte')}>
            <SelectTrigger className="w-[150px] h-8 text-xs bg-background">
              <SelectValue placeholder="Filtra Pattuglia" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Tutte">Tutte le Pattuglie</SelectItem>
              {pattuglie.map(p => (
                <SelectItem key={p!} value={p!}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select onValueChange={(val) => val && bulkUpdatePartecipazioni({ ragazziIds: ragazzi.map(r => r.id), eventiIds: visibleEventiIds, metodoPagamento: val as 'Contanti' | 'Bonifico' })}>
            <SelectTrigger className="w-[140px] h-8 text-xs bg-background">
              <Wallet className="mr-1 h-3.5 w-3.5" />
              <SelectValue placeholder="Metodo Tutti" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Contanti" className="text-xs">Tutti Contanti</SelectItem>
              <SelectItem value="Bonifico" className="text-xs">Tutti Carta / Bonifico</SelectItem>
            </SelectContent>
          </Select>

          <Button 
            size="sm" 
            variant="outline" 
            disabled={isBulkLoading}
            onClick={() => bulkUpdatePartecipazioni({ ragazziIds: visibleRagazziIds, eventiIds: visibleEventiIds, statoPresenza: 'Presente' })}
            className="h-8 text-xs bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-400 border-blue-200"
          >
            <CheckCheck className="h-3.5 w-3.5 mr-1" />
            Tutti Presenti
          </Button>

          <Button 
            size="sm" 
            variant="outline" 
            disabled={isBulkLoading}
            onClick={() => bulkUpdatePartecipazioni({ ragazziIds: visibleRagazziIds, eventiIds: visibleEventiIds, riscosso: true })}
            className="h-8 text-xs bg-green-500/10 hover:bg-green-500/20 text-green-700 dark:text-green-400 border-green-200"
          >
            <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
            Tutti Pagati
          </Button>

          <Button 
            size="sm" 
            variant="outline" 
            disabled={isBulkLoading}
            onClick={() => bulkUpdatePartecipazioni({ ragazziIds: visibleRagazziIds, eventiIds: visibleEventiIds, riscosso: false })}
            className="h-8 text-xs bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-400 border-red-200"
          >
            <XCircle className="h-3.5 w-3.5 mr-1" />
            Deseleziona Pagati
          </Button>

          <Dialog open={isEventiOpen} onOpenChange={open => { setIsEventiOpen(open); if(!open) setEditingEvento(null); }}>
            <DialogTrigger render={<Button size="sm" variant="outline" className="h-8 text-xs"><Settings2 className="mr-1 h-3.5 w-3.5" /> Gestisci Eventi</Button>} />
            <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
              <DialogHeader>
                <DialogTitle>Gestione Eventi e Uscite Reparto</DialogTitle>
              </DialogHeader>
              <div className="flex-1 overflow-auto space-y-4">
                <form onSubmit={handleEventSubmit} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                  <div className="space-y-1 col-span-2">
                    <Label className="text-xs">Nome Evento</Label>
                    <Input value={formData.nome_evento} onChange={e => setFormData({...formData, nome_evento: e.target.value})} required className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Quota (€)</Label>
                    <Input type="number" step="0.01" value={formData.quota_standard} onChange={e => setFormData({...formData, quota_standard: e.target.value})} required className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Data evento</Label>
                    <Input
                      type="date"
                      value={formData.data_inizio}
                      onChange={e => setFormData({ ...formData, data_inizio: e.target.value })}
                      required
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Metodo Pag.</Label>
                    <Select value={toCanonicalMetodo(formData.metodo_pagamento) === 'Contanti' ? 'Contanti' : 'Bonifico'} onValueChange={v => setFormData({...formData, metodo_pagamento: v || 'Contanti'})}>
                      <SelectTrigger className="h-8 text-xs min-w-[100px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Contanti">Contanti</SelectItem>
                        <SelectItem value="Bonifico">Carta / Bonifico</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select value={formData.tipo_evento} onValueChange={v => setFormData({...formData, tipo_evento: v || 'CI'})}>
                      <SelectTrigger className="h-8 text-xs min-w-[80px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CI">CI (Invernale)</SelectItem>
                        <SelectItem value="CE">CE (Estivo)</SelectItem>
                        <SelectItem value="USCITA">Uscita</SelectItem>
                        <SelectItem value="ALTRO">Altro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit" className="h-8 text-xs bg-green-600 hover:bg-green-700">
                    {editingEvento ? <Pencil className="h-3 w-3 mr-1" /> : <Plus className="h-3 w-3 mr-1" />}
                    {editingEvento ? 'Salva' : 'Aggiungi'}
                  </Button>
                </form>

                <div className="border rounded-md mt-4 text-sm">
                  <table className="w-full">
                    <thead className="bg-muted text-left">
                      <tr>
                        <th className="p-2">Evento</th>
                        <th className="p-2">Quota</th>
                        <th className="p-2">Tipo</th>
                        <th className="p-2">Azioni</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eventi.map(ev => (
                        <tr key={ev.id} className="border-t">
                          <td className="p-2 font-medium">{ev.nome_evento}</td>
                          <td className="p-2">€{ev.quota_standard}</td>
                          <td className="p-2">{ev.tipo_evento}</td>
                          <td className="p-2 flex gap-1">
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-blue-600" onClick={() => {
                              setEditingEvento(ev)
                              setFormData({ nome_evento: ev.nome_evento, quota_standard: ev.quota_standard?.toString()||'', tipo_evento: ev.tipo_evento||'USCITA', data_inizio: ev.data_inizio||'', metodo_pagamento: ev.metodo_pagamento || 'Contanti' })
                            }}>
                              <Pencil className="h-3 w-3" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500" onClick={() => deleteEvento(ev.id)}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Griglia Tabellare Desktop */}
      <div className="hidden md:block max-h-[calc(100dvh-18rem)] min-h-64 rounded-2xl border border-slate-200/80 bg-white overflow-auto relative shadow-2xs">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200/80 sticky top-0 z-10 shadow-2xs">
            <tr>
              <th className="px-3 py-2.5 font-bold border-b border-r border-slate-200/80 bg-slate-50 sticky left-0 min-w-[170px] z-20 text-[11px] text-slate-600 uppercase tracking-wider">Esploratore</th>
              {eventi.map(e => {
                const allPresentForEvent = visibleRagazziIds.length > 0 && visibleRagazziIds.every(rId => {
                  const p = partecipazioni.find(part => part.ragazzo_id === rId && part.evento_id === e.id)
                  return p?.stato_presenza === 'Presente' || p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PRESENTE' || p?.stato_presenza === 'PENDOLARE'
                })
                const allPaidForEvent = visibleRagazziIds.length > 0 && visibleRagazziIds.every(rId => {
                  const p = partecipazioni.find(part => part.ragazzo_id === rId && part.evento_id === e.id)
                  return p?.riscosso === true
                })

                return (
                  <th key={e.id} className="px-3 py-2 font-medium border-b border-r border-slate-200/80 text-center w-52 min-w-[200px]">
                    <div className="font-bold truncate text-[11px] leading-tight text-slate-800" title={e.nome_evento}>{e.nome_evento}</div>
                    <div className="text-[10px] text-agesci-blue font-semibold mb-1 tabular-nums">Standard: €{e.quota_standard}</div>
                    
                    {/* Controlli in Aggregato per Colonna Evento */}
                    <div className="flex items-center justify-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => bulkUpdatePartecipazioni({ ragazziIds: visibleRagazziIds, eventiIds: [e.id], statoPresenza: allPresentForEvent ? 'Assente' : 'Presente' })}
                        title={allPresentForEvent ? "Segna tutti assenti per questo evento" : "Segna tutti presenti per questo evento"}
                        className="text-[9px] bg-white border border-slate-200 px-1.5 py-0.5 rounded-md hover:bg-slate-100 font-semibold transition-colors shadow-2xs"
                      >
                        {allPresentForEvent ? '🟢 Pres' : 'Presenze'}
                      </button>
                      <button
                        type="button"
                        onClick={() => bulkUpdatePartecipazioni({ ragazziIds: visibleRagazziIds, eventiIds: [e.id], riscosso: !allPaidForEvent })}
                        title={allPaidForEvent ? "Deseleziona tutti i pagati" : "Segna tutti i pagati per questo evento"}
                        className="text-[9px] bg-white border border-slate-200 px-1.5 py-0.5 rounded-md hover:bg-slate-100 font-semibold transition-colors shadow-2xs"
                      >
                        {allPaidForEvent ? '💵 Pagati' : 'Pagati'}
                      </button>
                      <Select value={toCanonicalMetodo(e.metodo_pagamento) === 'Contanti' ? 'Contanti' : 'Bonifico'} onValueChange={(val) => val && bulkUpdatePartecipazioni({ ragazziIds: ragazzi.map(r => r.id), eventiIds: [e.id], metodoPagamento: val as 'Contanti' | 'Bonifico' })}>
                        <SelectTrigger className="h-5 w-14 text-[9px] px-1 border-slate-200 bg-white font-medium">
                          <SelectValue placeholder="Metodo" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Contanti" className="text-[10px]">💵 Contanti</SelectItem>
                          <SelectItem value="Bonifico" className="text-[10px]">🏦 Carta / Bonifico</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </th>
                )
              })}
              <th className="px-3 py-2 font-bold border-b border-slate-200/80 text-center bg-slate-50 sticky right-0 z-20 w-28 text-[11px] text-slate-600 uppercase tracking-wider">
                Totale pagato eventi · anno scout
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ragazziFiltrati.map((r, i) => {
              const rowParts = partecipazioni.filter(p => {
                if (p.ragazzo_id !== r.id || p.riscosso !== true) return false
                const ev = eventi.find(e => e.id === p.evento_id)
                return Boolean(ev && dateInWorkingYear(ev.data_inizio, currentYear))
              })
              const totalRow = rowParts.reduce((acc, p) => {
                const ev = eventi.find(e => e.id === p.evento_id)
                const quotaEffettiva = (p.quota_dovuta !== null && p.quota_dovuta !== undefined) 
                  ? Number(p.quota_dovuta) 
                  : (ev?.quota_standard || 0)
                return acc + quotaEffettiva
              }, 0)

              const isAllRagazzoPresent = visibleEventiIds.every(eId => {
                const p = partecipazioni.find(part => part.ragazzo_id === r.id && part.evento_id === eId)
                return p?.stato_presenza === 'Presente' || p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PRESENTE' || p?.stato_presenza === 'PENDOLARE'
              })
              const isAllRagazzoPaid = visibleEventiIds.every(eId => {
                const p = partecipazioni.find(part => part.ragazzo_id === r.id && part.evento_id === eId)
                return p?.riscosso === true
              })

              return (
                <TableRow key={r.id} className={cn("hover:bg-blue-50/40 transition-colors h-14", i % 2 === 0 ? "bg-white" : "bg-slate-50/40")}>
                  <TableCell className="px-3 py-1.5 border-r border-slate-200/80 font-medium sticky left-0 bg-inherit z-10">
                    <div className="flex items-center justify-between gap-1">
                      <div>
                        <div className="truncate font-semibold text-slate-900 max-w-[110px]">{r.nome} {r.cognome}</div>
                        <div className="text-[10px] text-slate-500 truncate font-normal">{r.pattuglia || 'Non assegnata'}</div>
                      </div>
                      
                      <div className="flex flex-col gap-0.5 items-end">
                        <button
                          type="button"
                          onClick={() => bulkUpdatePartecipazioni({ ragazziIds: [r.id], eventiIds: visibleEventiIds, statoPresenza: isAllRagazzoPresent ? 'Assente' : 'Presente' })}
                          title={isAllRagazzoPresent ? "Segna assente a tutti gli eventi" : "Segna presente a tutti gli eventi"}
                          className="text-[9px] border border-slate-200 px-1 py-0.5 rounded bg-white hover:bg-agesci-blue hover:text-white transition-colors font-medium"
                        >
                          {isAllRagazzoPresent ? '🟢 Pres' : '+ Pres'}
                        </button>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => bulkUpdatePartecipazioni({ ragazziIds: [r.id], eventiIds: visibleEventiIds, riscosso: !isAllRagazzoPaid })}
                            title={isAllRagazzoPaid ? "Deseleziona tutti i pagamenti" : "Segna pagato a tutti gli eventi"}
                            className="text-[9px] border border-slate-200 px-1 py-0.5 rounded bg-white hover:bg-emerald-600 hover:text-white transition-colors font-medium"
                          >
                            {isAllRagazzoPaid ? '💵 Pag' : '+ Pag'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  
                  {eventi.map(e => {
                    const p = partecipazioni.find(part => part.ragazzo_id === r.id && part.evento_id === e.id)
                    const isPresent = p?.stato_presenza === 'Presente' || p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PRESENTE' || p?.stato_presenza === 'PENDOLARE'
                    const isPendolare = p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PENDOLARE'
                    const isAssente = !p?.stato_presenza || p?.stato_presenza === 'Assente' || p?.stato_presenza === 'ASSENTE'
                    
                    return (
                      <TableCell key={e.id} className="p-1 border-r border-slate-200/80 align-top">
                        <div className="flex flex-col gap-1 w-full h-full justify-center">
                          <Select
                            value={p?.stato_presenza || 'Assente'}
                            onValueChange={(val) => updatePartecipazione(r.id, e.id, 'stato_presenza', val)}
                          >
                            <SelectTrigger className={cn("h-6 w-full text-[10px] px-1.5 rounded-full font-semibold transition-all border", 
                              isPresent 
                                ? isPendolare
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            )}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Presente" className="text-[10px] text-emerald-700 font-semibold">🟢 Presente</SelectItem>
                              <SelectItem value="Pendolare" className="text-[10px] text-amber-700 font-semibold">🟡 Pendolare</SelectItem>
                              <SelectItem value="Assente" className="text-[10px] text-rose-700 font-semibold">🔴 Assente</SelectItem>
                            </SelectContent>
                          </Select>

                          <div className={cn("flex items-center gap-1 w-full justify-between px-1", isAssente && "opacity-40")}>
                            <div className="flex items-center gap-1">
                              <Checkbox
                                checked={p?.riscosso || false}
                                onCheckedChange={(checked) => updatePartecipazione(r.id, e.id, 'riscosso', checked === true)}
                                className="h-4 w-4 touch-min"
                              />
                              <Select
                                value={toCanonicalMetodo(p?.metodo_pagamento || e.metodo_pagamento) === 'Contanti' ? 'Contanti' : 'Bonifico'}
                                onValueChange={(val) => updatePartecipazione(r.id, e.id, 'metodo_pagamento', val)}
                              >
                                <SelectTrigger className="h-5 w-14 text-[9px] px-1 border-0 shadow-none bg-transparent font-medium">
                                  <SelectValue placeholder="Metodo" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Contanti" className="text-[10px]">💵 Contanti</SelectItem>
                                  <SelectItem value="Bonifico" className="text-[10px]">🏦 Carta / Bonifico</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="flex items-center gap-0.5" title="Quota dovuta per questo ragazzo">
                              <span className="text-[9px] text-slate-400 font-semibold">€</span>
                              <Input
                                type="number"
                                step="0.5"
                                placeholder={e.quota_standard?.toString()}
                                value={p?.quota_dovuta !== null && p?.quota_dovuta !== undefined ? p.quota_dovuta : ''}
                                onChange={(evt) => {
                                  const val = evt.target.value === '' ? null : Number(evt.target.value)
                                  updatePartecipazione(r.id, e.id, 'quota_dovuta', val)
                                }}
                                className={cn("h-5 w-11 text-[9px] px-1 py-0 text-right font-bold tabular-nums border-slate-200 rounded-md", 
                                  isPendolare && "border-amber-400 bg-amber-50 text-amber-900"
                                )}
                              />
                            </div>
                          </div>
                        </div>
                      </TableCell>
                    )
                  })}
                  
                  <TableCell className="px-3 py-1 text-center font-bold text-emerald-800 bg-inherit sticky right-0 z-10 border-l border-slate-200/80 tabular-nums">
                    €{totalRow}
                  </TableCell>
                </TableRow>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Vista Card Mobile */}
      <div className="md:hidden space-y-4">
        {ragazziFiltrati.map((r) => {
          const rowParts = partecipazioni.filter(p => {
                if (p.ragazzo_id !== r.id || p.riscosso !== true) return false
                const ev = eventi.find(e => e.id === p.evento_id)
                return Boolean(ev && dateInWorkingYear(ev.data_inizio, currentYear))
              })
          const totalRow = rowParts.reduce((acc, p) => {
            const ev = eventi.find(e => e.id === p.evento_id)
            const quotaEffettiva = (p.quota_dovuta !== null && p.quota_dovuta !== undefined) 
              ? Number(p.quota_dovuta) 
              : (ev?.quota_standard || 0)
            return acc + quotaEffettiva
          }, 0)

          return (
            <div key={r.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
              <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{r.nome} {r.cognome}</h3>
                  <span className="text-xs text-slate-500 font-medium">{r.pattuglia || 'Senza Pattuglia'}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Tot. Versato CI/CE</span>
                  <span className="text-sm font-bold text-emerald-600 tabular-nums">€{totalRow}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {eventi.map(e => {
                  const p = partecipazioni.find(part => part.ragazzo_id === r.id && part.evento_id === e.id)
                  const isPresent = p?.stato_presenza === 'Presente' || p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PRESENTE' || p?.stato_presenza === 'PENDOLARE'
                  const isPendolare = p?.stato_presenza === 'Pendolare' || p?.stato_presenza === 'PENDOLARE'
                  const isPaid = p?.riscosso === true

                  return (
                    <div key={e.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-xs text-slate-800">{e.nome_evento}</span>
                        <span className="text-xs font-bold text-blue-600 tabular-nums">€{p?.quota_dovuta ?? e.quota_standard}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {/* Selettore presenza */}
                        <Select
                          value={p?.stato_presenza || 'Assente'}
                          onValueChange={(val) => updatePartecipazione(r.id, e.id, 'stato_presenza', val)}
                        >
                          <SelectTrigger className={cn("h-11 text-xs px-2.5 rounded-xl font-bold transition-all border min-h-[44px]", 
                            isPresent 
                              ? isPendolare
                                ? "bg-amber-500 text-white border-amber-600"
                                : "bg-emerald-600 text-white border-emerald-700"
                              : "bg-rose-50 text-rose-700 border-rose-200"
                          )}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Presente" className="text-xs text-emerald-700 font-semibold">🟢 Presente</SelectItem>
                            <SelectItem value="Pendolare" className="text-xs text-amber-700 font-semibold">🟡 Pendolare</SelectItem>
                            <SelectItem value="Assente" className="text-xs text-rose-700 font-semibold">🔴 Assente</SelectItem>
                          </SelectContent>
                        </Select>

                        {/* Stato pagamento */}
                        <button
                          type="button"
                          onClick={() => updatePartecipazione(r.id, e.id, 'riscosso', !isPaid)}
                          className={cn(
                            "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold border min-h-[44px] transition-all touch-min",
                            isPaid
                              ? "bg-blue-600 text-white border-blue-700 shadow-2xs"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          )}
                        >
                          {isPaid ? '✓ Pagato' : 'Non Pagato'}
                        </button>
                      </div>

                      {/* Metodo e quota individuali: disponibili anche nella vista smartphone */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="min-w-0 space-y-1">
                          <span className="block text-[10px] font-semibold text-slate-500">Metodo pagamento</span>
                          <Select
                            value={toCanonicalMetodo(p?.metodo_pagamento || e.metodo_pagamento) === 'Contanti' ? 'Contanti' : 'Bonifico'}
                            onValueChange={(val) => updatePartecipazione(r.id, e.id, 'metodo_pagamento', val)}
                          >
                            <SelectTrigger className="h-11 min-h-[44px] w-full rounded-xl bg-white px-2 text-xs">
                              <SelectValue placeholder="Metodo" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Contanti">💵 Contanti</SelectItem>
                              <SelectItem value="Bonifico">🏦 Carta / Bonifico</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="min-w-0 space-y-1">
                          <label className="block text-[10px] font-semibold text-slate-500">Quota individuale (€)</label>
                          <Input
                            type="number"
                            min="0"
                            step="0.5"
                            inputMode="decimal"
                            placeholder={String(e.quota_standard ?? '')}
                            value={p?.quota_dovuta !== null && p?.quota_dovuta !== undefined ? p.quota_dovuta : ''}
                            onChange={(event) => {
                              const value = event.target.value === '' ? null : Number(event.target.value)
                              updatePartecipazione(r.id, e.id, 'quota_dovuta', value)
                            }}
                            className="h-11 min-h-[44px] rounded-xl bg-white px-2 text-sm font-semibold tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <Dialog open={!!receiptTarget} onOpenChange={open => { if (!open && !savingReceipt) setReceiptTarget(null) }}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Carica ricevuta del campo</DialogTitle>
            <DialogDescription>Per {receiptTarget?.boy.nome} {receiptTarget?.boy.cognome} · {receiptTarget?.event.nome_evento}. Il pagamento sarà registrato una sola volta nella Cassa Reparto.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Quota effettivamente pagata (€)</Label><Input type="number" min="0" step="0.01" value={receiptTarget?.amount || ''} onChange={event => setReceiptTarget(prev => prev ? { ...prev, amount: event.target.value } : prev)} /></div>
            <div className="space-y-1"><Label>Metodo pagamento</Label><Select value={receiptTarget?.method || 'Bonifico'} onValueChange={value => setReceiptTarget(prev => prev ? { ...prev, method: (value || 'Bonifico') as 'Contanti' | 'Bonifico' } : prev)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Contanti">Contanti</SelectItem><SelectItem value="Bonifico">Carta / Bonifico</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label>Ricevuta / contabile (PDF o foto)</Label><Input type="file" accept="image/*,application/pdf" onChange={event => setReceiptFile(event.target.files?.[0] || null)} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setReceiptTarget(null)} disabled={savingReceipt}>Annulla</Button><Button onClick={confirmEventReceiptAndPay} disabled={savingReceipt || !receiptFile}>{savingReceipt ? 'Salvataggio…' : 'Registra pagamento e ricevuta'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
