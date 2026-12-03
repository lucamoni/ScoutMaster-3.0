'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, ClipboardCheck, Plus, Pencil, Trash2, Users, X, Save, Search, Loader2, BarChart3, ListChecks } from 'lucide-react'
import { toast } from 'sonner'

type Attendance = { id: string; riunione_id: string; ragazzo_id: string; nome: string; cognome: string; squadriglia: string; presente: boolean }
type Meeting = { id: string; anno_scout: string; data: string; titolo: string; note: string; presenze: Attendance[] }
type Props = { year: string; isRS?: boolean }

const todayForYear = (year: string) => {
  const today = new Date().toLocaleDateString('en-CA')
  const [start, end] = year.split('-')
  return today >= `${start}-10-01` && today <= `${end}-09-30` ? today : `${start}-10-01`
}
const dateLabel = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
const percent = (present: number, total: number) => total ? Math.round(present / total * 100) : 0

export default function PresenzeRiunioniClient({ year, isRS = false }: Props) {
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState<'registro' | 'ragazzi' | 'squadriglie'>('registro')
  const [month, setMonth] = useState('all')
  const [day, setDay] = useState('')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Meeting | null>(null)
  const [form, setForm] = useState({ data: todayForYear(year), titolo: '', note: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/riunioni-reparto?year=${encodeURIComponent(year)}`, { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Impossibile caricare le riunioni')
      const list: Meeting[] = payload.meetings || []
      setMeetings(list)
      setSelectedId(current => list.some(item => item.id === current) ? current : list[0]?.id || '')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Errore di caricamento')
    } finally { setLoading(false) }
  }, [year])

  useEffect(() => { void load() }, [load])

  const selected = meetings.find(item => item.id === selectedId) || null
  const filteredMeetings = useMemo(() => meetings.filter(item => {
    const m = item.data.slice(5, 7)
    return (month === 'all' || m === month) && (!day || item.data === day)
  }), [meetings, month, day])

  const allRows = useMemo(() => meetings.flatMap(meeting => meeting.presenze.map(row => ({ ...row, data: meeting.data, titolo: meeting.titolo }))), [meetings])
  const filteredRows = useMemo(() => allRows.filter(row => (month === 'all' || row.data.slice(5, 7) === month) && (!day || row.data === day)), [allRows, month, day])
  const boyStats = useMemo(() => {
    const map = new Map<string, { id: string; nome: string; cognome: string; squadriglia: string; presenti: number; totale: number }>()
    for (const row of filteredRows) {
      const item = map.get(row.ragazzo_id) || { id: row.ragazzo_id, nome: row.nome, cognome: row.cognome, squadriglia: row.squadriglia || 'Senza squadriglia', presenti: 0, totale: 0 }
      item.totale++
      if (row.presente) item.presenti++
      map.set(row.ragazzo_id, item)
    }
    return [...map.values()].sort((a, b) => a.cognome.localeCompare(b.cognome, 'it') || a.nome.localeCompare(b.nome, 'it'))
  }, [filteredRows])
  const squadStats = useMemo(() => {
    const map = new Map<string, { nome: string; presenti: number; totale: number }>()
    for (const row of filteredRows) {
      const name = row.squadriglia || 'Senza squadriglia'
      const item = map.get(name) || { nome: name, presenti: 0, totale: 0 }
      item.totale++
      if (row.presente) item.presenti++
      map.set(name, item)
    }
    return [...map.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
  }, [filteredRows])

  const startCreate = () => {
    setEditing(null)
    setForm({ data: todayForYear(year), titolo: '', note: '' })
    setShowForm(true)
  }
  const startEdit = (meeting: Meeting) => {
    setEditing(meeting)
    setForm({ data: meeting.data, titolo: meeting.titolo, note: meeting.note || '' })
    setShowForm(true)
  }
  const saveMeeting = async () => {
    setSaving(true)
    try {
      const response = await fetch(editing ? `/api/riunioni-reparto/${editing.id}` : '/api/riunioni-reparto', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing ? form : { ...form, anno_scout: year })
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Salvataggio non riuscito')
      if (editing) {
        setMeetings(current => current.map(item => item.id === editing.id ? payload.meeting : item))
        setSelectedId(editing.id)
      } else {
        setMeetings(current => [payload.meeting, ...current])
        setSelectedId(payload.meeting.id)
      }
      setShowForm(false)
      toast.success(editing ? 'Riunione aggiornata' : 'Riunione creata')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Errore di salvataggio')
    } finally { setSaving(false) }
  }
  const deleteMeeting = async (meeting: Meeting) => {
    if (!window.confirm(`Eliminare la riunione "${meeting.titolo}" del ${dateLabel(meeting.data)} e tutto il relativo registro presenze?`)) return
    try {
      const response = await fetch(`/api/riunioni-reparto/${meeting.id}`, { method: 'DELETE' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Eliminazione non riuscita')
      setMeetings(current => current.filter(item => item.id !== meeting.id))
      setSelectedId(current => current === meeting.id ? '' : current)
      toast.success('Riunione eliminata')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Errore') }
  }
  const updatePresence = (boyId: string, presente: boolean) => {
    if (!selected) return
    setMeetings(current => current.map(meeting => meeting.id !== selected.id ? meeting : ({
      ...meeting, presenze: meeting.presenze.map(row => row.ragazzo_id === boyId ? { ...row, presente } : row)
    })))
  }
  const saveAttendance = async () => {
    if (!selected) return
    setSaving(true)
    try {
      const response = await fetch(`/api/riunioni-reparto/${selected.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presenze: selected.presenze.map(row => ({ ragazzo_id: row.ragazzo_id, presente: row.presente })) })
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Presenze non salvate')
      setMeetings(current => current.map(item => item.id === selected.id ? payload.meeting : item))
      toast.success('Registro presenze salvato')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Errore') }
    finally { setSaving(false) }
  }

  const totalPresent = selected?.presenze.filter(row => row.presente).length || 0
  const totalBoys = selected?.presenze.length || 0
  const filteredBoys = selected?.presenze.filter(row => `${row.cognome} ${row.nome} ${row.squadriglia}`.toLowerCase().includes(search.toLowerCase())) || []

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-500"><CalendarDays className="h-4 w-4" /> Reparto / Registro riunioni</div>
          <h1 className="mt-1 text-2xl font-bold text-agesci-blue">Presenze riunioni</h1>
          <p className="mt-1 text-sm text-slate-600">Registro dei ragazzi del Reparto · Anno scout {year.replace('-', '/')}</p>
        </div>
        {!isRS && <button onClick={startCreate} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-agesci-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-agesci-blue-light"><Plus className="h-4 w-4" /> Nuova riunione</button>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border bg-white p-4"><div className="text-xs font-medium text-slate-500">Riunioni registrate</div><div className="mt-1 text-2xl font-bold text-slate-900">{meetings.length}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs font-medium text-slate-500">Ragazzi in archivio</div><div className="mt-1 text-2xl font-bold text-slate-900">{new Set(allRows.map(row => row.ragazzo_id)).size}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs font-medium text-slate-500">Presenze registrate</div><div className="mt-1 text-2xl font-bold text-emerald-700">{allRows.filter(row => row.presente).length}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs font-medium text-slate-500">Percentuale generale</div><div className="mt-1 text-2xl font-bold text-slate-900">{percent(allRows.filter(row => row.presente).length, allRows.length)}%</div></div>
      </div>

      {showForm && !isRS && <div className="rounded-xl border border-sky-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-slate-900">{editing ? 'Modifica riunione' : 'Crea una riunione'}</h2><button onClick={() => setShowForm(false)} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Chiudi"><X className="h-5 w-5" /></button></div>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 text-sm font-medium text-slate-700">Data<input type="date" value={form.data} onChange={e => setForm({ ...form, data: e.target.value })} className="min-h-11 w-full rounded-lg border border-slate-300 px-3" /></label>
          <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-2">Titolo / attività<input value={form.titolo} onChange={e => setForm({ ...form, titolo: e.target.value })} maxLength={160} placeholder="Es. Riunione settimanale" className="min-h-11 w-full rounded-lg border border-slate-300 px-3" /></label>
          <label className="space-y-1 text-sm font-medium text-slate-700 md:col-span-3">Note (facoltative)<textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} maxLength={4000} rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        </div>
        <div className="mt-3 flex justify-end gap-2"><button onClick={() => setShowForm(false)} className="rounded-lg border px-4 py-2 text-sm">Annulla</button><button disabled={saving} onClick={saveMeeting} className="inline-flex items-center gap-2 rounded-lg bg-agesci-blue px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />}<Save className="h-4 w-4" /> Salva riunione</button></div>
      </div>}

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-3">
        <label className="space-y-1 text-xs font-semibold text-slate-600">Mese
          <select value={month} onChange={e => setMonth(e.target.value)} className="block min-h-10 rounded-lg border px-3 text-sm font-normal"><option value="all">Tutto l’anno</option>{['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'].map((name,i)=><option key={i} value={String(i+1).padStart(2,'0')}>{name}</option>)}</select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-600">Giornata
          <input type="date" value={day} onChange={e => setDay(e.target.value)} className="block min-h-10 rounded-lg border px-3 text-sm font-normal" />
        </label>
        <label className="min-w-[220px] flex-1 space-y-1 text-xs font-semibold text-slate-600">Cerca ragazzo/a o Squadriglia
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Nome, cognome o Squadriglia" className="block min-h-10 w-full rounded-lg border px-3 text-sm font-normal" />
        </label>
        {(month !== 'all' || day || search) && <button onClick={() => { setMonth('all'); setDay(''); setSearch('') }} className="min-h-10 rounded-lg border px-3 text-sm text-slate-600 hover:bg-slate-50">Azzera filtri</button>}
        <span className="text-xs text-slate-500">{filteredRows.length} registrazioni nel periodo selezionato</span>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-2">
        <button onClick={() => setView('registro')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${view === 'registro' ? 'bg-agesci-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}><ListChecks className="h-4 w-4" /> Registro</button>
        <button onClick={() => setView('ragazzi')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${view === 'ragazzi' ? 'bg-agesci-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}><Users className="h-4 w-4" /> Per ragazzo/a</button>
        <button onClick={() => setView('squadriglie')} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${view === 'squadriglie' ? 'bg-agesci-blue text-white' : 'text-slate-600 hover:bg-slate-100'}`}><BarChart3 className="h-4 w-4" /> Per Squadriglia</button>
      </div>

      {view === 'registro' && <div className="grid gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.6fr)]">
        <section className="overflow-hidden rounded-xl border bg-white">
          <div className="border-b p-3"><h2 className="font-semibold text-slate-900">Storico riunioni</h2><div className="mt-3 grid grid-cols-2 gap-2"><select value={month} onChange={e => setMonth(e.target.value)} className="min-h-10 rounded-lg border px-2 text-sm"><option value="all">Tutti i mesi</option>{['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'].map((name,i)=><option key={i} value={String(i+1).padStart(2,'0')}>{name}</option>)}</select><input type="date" value={day} onChange={e => setDay(e.target.value)} className="min-h-10 min-w-0 rounded-lg border px-2 text-sm" aria-label="Filtra per giornata" /></div></div>
          {loading ? <div className="p-8 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />Caricamento…</div> : filteredMeetings.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">Nessuna riunione per il filtro selezionato.</p> : <div className="max-h-[650px] divide-y overflow-y-auto">{filteredMeetings.map(meeting => <button key={meeting.id} onClick={() => setSelectedId(meeting.id)} className={`w-full p-3 text-left hover:bg-slate-50 ${selectedId === meeting.id ? 'border-l-4 border-scout-gold bg-sky-50' : ''}`}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="text-xs capitalize text-slate-500">{dateLabel(meeting.data)}</div><div className="mt-1 truncate font-semibold text-slate-900">{meeting.titolo}</div><div className="mt-1 text-xs text-slate-500">{meeting.presenze.filter(row => row.presente).length}/{meeting.presenze.length} presenti</div></div><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">{percent(meeting.presenze.filter(row => row.presente).length, meeting.presenze.length)}%</span></div></button>)}</div>}
        </section>

        <section className="min-w-0 rounded-xl border bg-white">
          {!selected ? <div className="p-10 text-center text-slate-500"><CalendarDays className="mx-auto mb-3 h-8 w-8" /><p className="font-medium">Seleziona una riunione o creane una nuova</p></div> : <>
            <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-start sm:justify-between"><div><div className="text-xs capitalize text-slate-500">{dateLabel(selected.data)}</div><h2 className="mt-1 text-lg font-bold text-slate-900">{selected.titolo}</h2>{selected.note && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{selected.note}</p>}<div className="mt-2 text-sm font-medium text-emerald-700">{totalPresent} presenti su {totalBoys} ragazzi ({percent(totalPresent,totalBoys)}%)</div></div>{!isRS && <div className="flex shrink-0 gap-2"><button onClick={() => startEdit(selected)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50"><Pencil className="h-4 w-4" /> Modifica</button><button onClick={() => deleteMeeting(selected)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Elimina</button></div>}</div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3"><div className="relative min-w-[180px] flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cerca ragazzo o Squadriglia" className="min-h-10 w-full rounded-lg border pl-9 pr-3 text-sm" /></div><div className="flex gap-2"><button onClick={() => selected.presenze.forEach(row => updatePresence(row.ragazzo_id, true))} className="rounded-lg border border-emerald-200 px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Tutti presenti</button><button onClick={() => selected.presenze.forEach(row => updatePresence(row.ragazzo_id, false))} className="rounded-lg border px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Tutti assenti</button></div></div>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Ragazzo/a</th><th className="px-4 py-3">Squadriglia</th><th className="px-4 py-3 text-center">Presente</th></tr></thead><tbody className="divide-y">{filteredBoys.map(row => <tr key={row.ragazzo_id} className="hover:bg-slate-50"><td className="px-4 py-3 font-medium text-slate-900">{row.cognome} {row.nome}</td><td className="px-4 py-3 text-slate-600">{row.squadriglia || '—'}</td><td className="px-4 py-3 text-center"><input type="checkbox" checked={row.presente} onChange={e => updatePresence(row.ragazzo_id, e.target.checked)} aria-label={`Presente: ${row.nome} ${row.cognome}`} className="h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" /></td></tr>)}</tbody></table></div>
            <div className="flex justify-end border-t p-3"><button onClick={saveAttendance} disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />} Salva presenze</button></div>
          </>}
        </section>
      </div>}

      {view === 'ragazzi' && <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-4"><h2 className="font-semibold text-slate-900">Storico individuale</h2><p className="mt-1 text-sm text-slate-500">Presenze e assenze calcolate sulle riunioni registrate nell’anno scout.</p></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Ragazzo/a</th><th className="px-4 py-3">Squadriglia</th><th className="px-4 py-3 text-right">Presenti</th><th className="px-4 py-3 text-right">Assenti</th><th className="px-4 py-3 text-right">Frequenza</th></tr></thead><tbody className="divide-y">{boyStats.filter(row => `${row.cognome} ${row.nome} ${row.squadriglia}`.toLowerCase().includes(search.toLowerCase())).map(row => <tr key={row.id}><td className="px-4 py-3 font-medium">{row.cognome} {row.nome}</td><td className="px-4 py-3">{row.squadriglia}</td><td className="px-4 py-3 text-right text-emerald-700">{row.presenti}</td><td className="px-4 py-3 text-right text-red-700">{row.totale-row.presenti}</td><td className="px-4 py-3 text-right font-semibold">{percent(row.presenti,row.totale)}%</td></tr>)}</tbody></table></div></section>}

      {view === 'squadriglie' && <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-4"><h2 className="font-semibold text-slate-900">Confronto Squadriglie</h2><p className="mt-1 text-sm text-slate-500">Percentuale di partecipazione dei ragazzi per Squadriglia.</p></div><div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">{squadStats.map(row => <div key={row.nome} className="rounded-xl border p-4"><div className="font-semibold text-slate-900">{row.nome}</div><div className="mt-2 flex items-end justify-between"><div className="text-2xl font-bold text-agesci-blue">{percent(row.presenti,row.totale)}%</div><div className="text-xs text-slate-500">{row.presenti} presenze / {row.totale-row.presenti} assenze</div></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${percent(row.presenti,row.totale)}%` }} /></div></div>)}</div></section>}

      <p className="text-xs text-slate-500">Il registro riguarda esclusivamente i ragazzi e conserva nome e Squadriglia al momento della riunione: le modifiche successive all’anagrafica non alterano lo storico.</p>
    </div>
  )
}