'use client'

import { useState } from 'react'
import {
  Home, CalendarDays, Wallet, CheckCircle2, FileText, Menu, X,
  ChevronRight, Search, SlidersHorizontal, CircleCheck,
  ArrowDownLeft, ArrowUpRight,
} from 'lucide-react'

type Tab = 'home' | 'presenze' | 'pagamenti' | 'cassa' | 'documenti'

const demoBoys = [
  { id: '1', name: 'Andrea Bianchi', patrol: 'Volpi', status: 'Presente', paid: true },
  { id: '2', name: 'Giulia Rossi', patrol: 'Aquile', status: 'Pendolare', paid: false },
  { id: '3', name: 'Marco Verdi', patrol: 'Lupi', status: 'Assente', paid: false },
  { id: '4', name: 'Sara Neri', patrol: 'Volpi', status: 'Presente', paid: true },
]

const money = (value: number) => value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })

export default function MobileDemoPage() {
  const [tab, setTab] = useState<Tab>('home')
  const [menu, setMenu] = useState(false)
  const [boys, setBoys] = useState(demoBoys)
  const [method, setMethod] = useState<Record<string, string>>({ '2': 'Contanti' })
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const filteredBoys = boys.filter(b => `${b.name} ${b.patrol}`.toLowerCase().includes(query.toLowerCase()))
  const nav: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'presenze', label: 'Presenze', icon: CalendarDays },
    { id: 'pagamenti', label: 'Pagamenti', icon: CheckCircle2 },
    { id: 'cassa', label: 'Cassa', icon: Wallet },
    { id: 'documenti', label: 'Documenti', icon: FileText },
  ]

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top_right,_rgba(14,116,144,0.10),_transparent_34rem)] bg-slate-100 text-slate-900">
      <div className="mx-auto min-h-screen max-w-lg bg-[#f7f9fc] shadow-[0_18px_70px_rgba(15,41,60,0.12)] ring-1 ring-slate-200/70">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 shadow-[0_4px_18px_rgba(15,41,60,0.05)] backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#002B49] text-lg font-black text-[#FFB81C]">S</div>
              <div><p className="font-extrabold tracking-tight text-[#002B49]">ScoutMaster</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Demo interfaccia mobile</p></div>
            </div>
            <button onClick={() => setMenu(true)} className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-slate-100" aria-label="Apri menu"><Menu /></button>
          </div>
        </header>

        <main className="space-y-4 px-3 pb-28 pt-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            DEMO: dati inventati. Nessuna modifica viene salvata nel gestionale.
          </div>

          {tab === 'home' && <>
            <section className="relative isolate overflow-hidden rounded-[1.8rem] bg-gradient-to-br from-[#075477] via-[#003b5c] to-[#00243d] p-5 text-white shadow-xl shadow-sky-950/15">
              <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full border-[26px] border-white/[0.06]" /><p className="text-xs font-semibold uppercase tracking-widest text-[#ffcf58]">Reparto · Anno scout 2026/27</p>
              <h1 className="mt-2 text-2xl font-black">Buongiorno, Capo!</h1>
              <p className="mt-1 text-sm text-sky-100">Ecco la situazione del reparto.</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-sky-100">Ragazzi attivi</p><p className="mt-1 text-2xl font-extrabold">24</p></div>
                <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-sky-100">Quote da saldare</p><p className="mt-1 text-2xl font-extrabold">{money(185)}</p></div>
              </div>
            </section>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Presenze & Uscite', value: 'Gestisci partecipazioni', icon: CalendarDays, target: 'presenze' as Tab },
                { label: 'Pagamenti', value: '4 quote da saldare', icon: CheckCircle2, target: 'pagamenti' as Tab },
                { label: 'Cassa & Spese', value: 'Movimenti e rimborsi', icon: Wallet, target: 'cassa' as Tab },
                { label: 'Documenti', value: 'Archivio e ricevute', icon: FileText, target: 'documenti' as Tab },
              ].map(item => <button key={item.label} onClick={() => setTab(item.target)} className="rounded-[1.35rem] border border-slate-200/80 bg-white p-4 text-left shadow-[0_5px_18px_rgba(15,41,60,0.05)] transition duration-200 active:scale-[.98] hover:-translate-y-0.5 hover:shadow-lg">
                <item.icon className="h-6 w-6 text-[#005B85]" /><p className="mt-3 font-bold">{item.label}</p><p className="mt-1 text-xs text-slate-500">{item.value}</p><ChevronRight className="ml-auto mt-2 h-4 w-4 text-slate-400" />
              </button>)}
            </div>
            <section className="rounded-2xl border bg-white p-4">
              <h2 className="font-bold">Attività recenti</h2>
              <div className="mt-3 space-y-3 text-sm">
                <p className="flex items-center gap-3"><span className="rounded-xl bg-emerald-50 p-2 text-emerald-700"><CircleCheck /></span><span><b>Uscita Bosco</b><span className="block text-xs text-slate-500">12 partecipazioni registrate</span></span></p>
                <p className="flex items-center gap-3"><span className="rounded-xl bg-amber-50 p-2 text-amber-700"><Wallet /></span><span><b>Quote da verificare</b><span className="block text-xs text-slate-500">4 pagamenti ancora aperti</span></span></p>
              </div>
            </section>
          </>}

          {tab === 'presenze' && <>
            <section><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Reparto / Attività</p><h1 className="mt-1 text-2xl font-black">Presenze & Uscite</h1><p className="mt-1 text-sm text-slate-500">Uscita di reparto · Domenica 14 dicembre</p></section>
            <div className="grid grid-cols-3 gap-2">
              {[['Presenti', boys.filter(b => b.status === 'Presente').length], ['Pendolari', boys.filter(b => b.status === 'Pendolare').length], ['Assenti', boys.filter(b => b.status === 'Assente').length]].map(([label, count]) => <div key={label} className="rounded-xl border bg-white p-3"><p className="text-xs text-slate-500">{label}</p><p className="text-xl font-extrabold">{count}</p></div>)}
            </div>
            <div className="flex gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border bg-white px-3"><Search className="h-4 w-4 text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Cerca ragazzo..." className="h-11 w-full min-w-0 bg-transparent text-base outline-none" /></div>
              <button onClick={() => setShowFilters(!showFilters)} className="flex h-11 w-11 items-center justify-center rounded-xl border bg-white" aria-label="Filtri"><SlidersHorizontal /></button>
            </div>
            {showFilters && <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">Filtro demo: usa la ricerca per nome o squadriglia.</p>}
            {filteredBoys.map(b => <article key={b.id} className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between"><div><p className="font-bold">{b.name}</p><p className="text-xs text-slate-500">Squadriglia {b.patrol}</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{b.status}</span></div>
              <div className="grid grid-cols-3 gap-2">{(['Presente', 'Pendolare', 'Assente'] as const).map(status => <button key={status} onClick={() => setBoys(prev => prev.map(x => x.id === b.id ? { ...x, status } : x))} className={`min-h-11 rounded-xl border px-1 text-xs font-bold ${b.status === status ? 'border-[#005B85] bg-sky-50 text-[#004568]' : 'border-slate-200 bg-white text-slate-600'}`}>{status}</button>)}</div>
              <div className="flex items-center justify-between border-t pt-3"><span className="text-sm text-slate-600">Quota pagata</span><button onClick={() => setBoys(prev => prev.map(x => x.id === b.id ? { ...x, paid: !x.paid } : x))} className={`min-h-11 rounded-xl px-4 text-sm font-bold ${b.paid ? 'bg-emerald-600 text-white' : 'border border-slate-300 bg-white'}`}>{b.paid ? '✓ Pagato' : 'Da saldare'}</button></div>
              <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold text-slate-500">Metodo pagamento<select value={method[b.id] || 'Bonifico'} onChange={e => setMethod(prev => ({ ...prev, [b.id]: e.target.value }))} className="mt-1 h-11 w-full rounded-xl border bg-white px-2 text-sm text-slate-900"><option value="Bonifico">Carta / Bonifico</option><option value="Contanti">Contanti</option></select></label><label className="text-xs font-semibold text-slate-500">Quota individuale<input type="number" defaultValue="15" className="mt-1 h-11 w-full rounded-xl border bg-white px-2 text-sm text-slate-900" /></label></div>
            </article>)}
          </>}

          {tab === 'pagamenti' && <>
            <section><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Cassa / Quote</p><h1 className="mt-1 text-2xl font-black">Pagamenti da saldare</h1><p className="mt-1 text-sm text-slate-500">Riepilogo delle quote aperte per ragazzo.</p></section>
            <div className="rounded-2xl bg-[#002B49] p-4 text-white"><p className="text-sm text-sky-100">Totale ancora da saldare</p><p className="mt-1 text-3xl font-black">{money(185)}</p><p className="mt-1 text-xs text-sky-100">4 quote · dati dimostrativi</p></div>
            {['Andrea Bianchi', 'Giulia Rossi', 'Tommaso Galli', 'Elena Blu'].map((name, i) => <article key={name} className="rounded-2xl border bg-white p-4"><div className="flex justify-between gap-2"><div><p className="font-bold">{name}</p><p className="text-xs text-slate-500">{['Censimento', 'Uscita neve', 'Quota mensile', 'Campo'][i]}</p></div><p className="font-extrabold tabular-nums">{money([50, 35, 40, 60][i])}</p></div><label className="mt-3 block text-xs font-semibold text-slate-500">Metodo per questo saldo<select className="mt-1 h-11 w-full rounded-xl border bg-white px-3 text-sm" defaultValue="Bonifico"><option value="Bonifico">Carta / Bonifico</option><option value="Contanti">Contanti</option></select></label><button className="mt-3 min-h-11 w-full rounded-xl bg-[#005B85] font-bold text-white" onClick={e => { (e.currentTarget as HTMLButtonElement).textContent = '✓ Segnato nella demo' }}>Segna come saldato (demo)</button></article>)}
          </>}

          {tab === 'cassa' && <>
            <section><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Amministrazione</p><h1 className="mt-1 text-2xl font-black">Cassa & Spese</h1><p className="mt-1 text-sm text-slate-500">Riepilogo movimenti del reparto.</p></section>
            <div className="grid grid-cols-2 gap-3"><div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">Entrate</p><p className="mt-1 text-2xl font-black text-emerald-700">{money(1240)}</p></div><div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-500">Uscite</p><p className="mt-1 text-2xl font-black text-rose-700">{money(685)}</p></div></div>
            <div className="rounded-2xl border bg-white p-4"><p className="font-bold">Ultimi movimenti</p><div className="mt-3 space-y-4">{[{name:'Quota uscita reparto',date:'10 dic 2026',amount:45,in:true},{name:'Materiale attività',date:'9 dic 2026',amount:28.5,in:false},{name:'Quota mensile',date:'7 dic 2026',amount:20,in:true}].map(m => <div key={m.name} className="flex items-center gap-3"><span className={`rounded-xl p-2 ${m.in?'bg-emerald-50 text-emerald-700':'bg-rose-50 text-rose-700'}`}>{m.in?<ArrowDownLeft />:<ArrowUpRight />}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{m.name}</p><p className="text-xs text-slate-500">{m.date}</p></div><p className={`font-bold tabular-nums ${m.in?'text-emerald-700':'text-rose-700'}`}>{m.in?'+':'−'}{money(m.amount)}</p></div>)}</div></div>
            <button onClick={() => setTab('documenti')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border bg-white font-bold"><FileText className="h-5 w-5" />Apri archivio documenti</button>
          </>}

          {tab === 'documenti' && <>
            <section><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Archivio</p><h1 className="mt-1 text-2xl font-black">Documenti & Ricevute</h1><p className="mt-1 text-sm text-slate-500">File organizzati e facilmente consultabili da telefono.</p></section>
            {['Ricevute pagamenti', 'Scontrini e rimborsi', 'Documenti censimento', 'Privacy e autorizzazioni'].map((name, i) => <button key={name} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border bg-white p-4 text-left"><span className="rounded-xl bg-sky-50 p-2.5 text-[#005B85]"><FileText /></span><span className="flex-1"><span className="block font-bold">{name}</span><span className="text-xs text-slate-500">{[12, 8, 24, 21][i]} file · archivio demo</span></span><ChevronRight className="h-5 w-5 text-slate-400" /></button>)}
          </>}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_rgba(15,41,60,0.09)] backdrop-blur-xl">
          <div className="mx-auto grid h-16 max-w-lg grid-cols-5">{nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setQuery('') }} className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold ${tab === id ? 'text-[#002B49]' : 'text-slate-500'}`}><span className={`rounded-full p-1 ${tab === id ? "bg-sky-100 text-[#005B85]" : "text-slate-500"}`}><Icon className="h-5 w-5" /></span><span>{label}</span></button>)}</div>
        </nav>

        {menu && <div className="fixed inset-0 z-50 flex items-end bg-slate-950/50" onClick={() => setMenu(false)}><section className="w-full rounded-t-3xl bg-white p-5 pb-10" onClick={e => e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-500">ScoutMaster</p><h2 className="text-xl font-black">Menu mobile demo</h2></div><button onClick={() => setMenu(false)} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100" aria-label="Chiudi"><X /></button></div>{nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setTab(id); setMenu(false) }} className="flex min-h-14 w-full items-center gap-3 border-b text-left font-semibold"><Icon className="h-5 w-5 text-[#005B85]" />{label}<ChevronRight className="ml-auto h-4 w-4" /></button>)}</section></div>}
      </div>
    </div>
  )
}
