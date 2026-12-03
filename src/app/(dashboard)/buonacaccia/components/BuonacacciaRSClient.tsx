'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { CalendarDays, MapPin, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react'

type EventRow = { id: string; titolo: string; categoria: string; branca: string; luogo?: string|null; regione?: string|null; data_inizio?: string|null; data_fine?: string|null; apertura_iscrizioni?: string|null; chiusura_iscrizioni?: string|null; url_evento?: string|null; costo_evento?: number|null; note?: string|null }
type CandidatureRow = { id: string; evento_id: string; user_id: string; stato_iscrizione: string|null; data_candidatura?: string|null }
const dateLabel = (value?: string|null) => value ? new Date(value+'T12:00:00').toLocaleDateString('it-IT',{day:'2-digit',month:'long',year:'numeric'}) : 'Data da definire'
const money = (value?: number|null) => value == null ? null : new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(Number(value))

export default function BuonacacciaRSClient({ eventi: initialEvents, candidature: initialCandidatures }: { eventi: EventRow[]; candidature: CandidatureRow[] }) {
  const db = createClient() as any
  const [events] = useState(initialEvents)
  const [candidatures,setCandidatures] = useState(initialCandidatures)
  const [busy,setBusy] = useState<string|null>(null)

  const toggle = async (event: EventRow) => {
    if (busy) return
    setBusy(event.id)
    try {
      const current = candidatures.find(item => item.evento_id === event.id)
      if (current) {
        const { error } = await db.from('candidature_buonacaccia').delete().eq('id',current.id).eq('user_id',(await db.auth.getUser()).data.user?.id)
        if (error) throw error
        setCandidatures(rows => rows.filter(item => item.id !== current.id))
        toast.success('Candidatura annullata')
      } else {
        const { data: authData, error: authError } = await db.auth.getUser()
        if (authError || !authData.user) throw new Error('Sessione non valida: accedi nuovamente')
        const row = { id: crypto.randomUUID(), evento_id:event.id, ragazzo_id:null, user_id:authData.user.id, stato_iscrizione:'Interessato', quota_pagata:false, metodo_pagamento:null, data_candidatura:new Date().toISOString(), note:null }
        const { error } = await db.from('candidature_buonacaccia').insert(row)
        if (error) throw error
        setCandidatures(rows => [...rows,{ id:row.id,evento_id:event.id,user_id:row.user_id,stato_iscrizione:row.stato_iscrizione,data_candidatura:row.data_candidatura }])
        toast.success('Candidatura inviata allo staff')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Operazione non riuscita')
    } finally { setBusy(null) }
  }

  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div><p className="text-sm font-medium text-slate-500">Area Rover e Scolte</p><h1 className="mt-1 text-2xl font-bold text-agesci-blue">BuonaCaccia R/S</h1><p className="mt-1 text-sm text-slate-600">Eventi dedicati a Rover e Scolte. Puoi gestire esclusivamente le tue candidature.</p></div>
      <a className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-medium" href="https://buonacaccia.agesci.it/Events.aspx?RID=&CID=3000000" target="_blank" rel="noopener noreferrer">Catalogo AGESCI R/S <ExternalLink className="h-4 w-4"/></a>
    </header>
    {events.length === 0 ? <div className="rounded-xl border border-dashed bg-white p-8 text-center"><CalendarDays className="mx-auto h-8 w-8 text-slate-400"/><h2 className="mt-3 font-semibold">Nessun evento R/S caricato</h2><p className="mt-1 text-sm text-slate-500">Gli eventi R/S saranno mostrati qui quando importati nel catalogo ScoutMaster.</p><a className="mt-3 inline-block text-sm font-semibold text-blue-700 underline" href="https://buonacaccia.agesci.it/Events.aspx?RID=&CID=3000000" target="_blank" rel="noopener noreferrer">Consulta gli eventi sul portale AGESCI</a></div> : <div className="grid gap-4 md:grid-cols-2">
      {events.map(event => {
        const own = candidatures.find(item => item.evento_id === event.id)
        return <article key={event.id} className="flex flex-col rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2"><span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">{event.categoria || 'Evento R/S'}</span>{own && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4"/> Candidatura inviata</span>}</div>
          <h2 className="mt-3 text-lg font-bold text-slate-900">{event.titolo}</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0"/><span>{dateLabel(event.data_inizio)}{event.data_fine ? ' – '+dateLabel(event.data_fine) : ''}</span></div>
            {(event.luogo || event.regione) && <div className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0"/><span>{event.luogo || event.regione}</span></div>}
            {money(event.costo_evento) && <p className="font-semibold text-slate-800">Quota: {money(event.costo_evento)}</p>}
            {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-4 mt-4">
            {event.url_evento && <a className="text-sm text-blue-700 underline" href={event.url_evento} target="_blank" rel="noopener noreferrer">Dettagli evento</a>}
            <Button className="ml-auto" variant={own ? 'outline' : 'default'} disabled={busy === event.id} onClick={() => void toggle(event)}>
              {busy === event.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}{own ? 'Annulla candidatura' : 'Invia candidatura'}
            </Button>
          </div>
        </article>
      })}
    </div>}
  </div>
}
