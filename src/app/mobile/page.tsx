import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAppRole } from '@/lib/security/roles'
import {
  ArrowRight, CalendarDays, CheckCircle2, FileText, Users,
  Wallet, Banknote, ClipboardCheck, Compass, ScanLine, FolderArchive,
  ShieldCheck, FileSpreadsheet, Bell, Settings, Globe, LayoutDashboard,
  AlertTriangle,
} from 'lucide-react'

const staffSections = [
  {
    title: 'Reparto e attività',
    description: 'Ragazzi, squadriglie, presenze ed eventi',
    items: [
      { href: '/mobile/anagrafica', title: 'Anagrafica e squadriglie', description: 'Schede ragazzi, contatti e pattuglie', icon: Users, tone: 'bg-violet-50 text-violet-800' },
      { href: '/mobile/panoramica', title: 'Panoramica reparto', description: 'Situazione generale del reparto', icon: LayoutDashboard, tone: 'bg-sky-50 text-sky-800' },
      { href: '/mobile/presenze', title: 'Presenze, uscite e campi', description: 'Eventi, partecipanti, presenze e quote', icon: CalendarDays, tone: 'bg-blue-50 text-blue-800' },
      { href: '/mobile/riunioni-reparto', title: 'Riunioni reparto', description: 'Registro e storico presenze', icon: ClipboardCheck, tone: 'bg-indigo-50 text-indigo-800' },
      { href: '/mobile/buonacaccia', title: 'BuonaCaccia', description: 'Attività e collegamenti scout', icon: Compass, tone: 'bg-teal-50 text-teal-800' },
      { href: '/mobile/panoramica-mancanti', title: 'Quote mancanti', description: 'Controllo delle quote da ricevere', icon: AlertTriangle, tone: 'bg-orange-50 text-orange-800' },
    ],
  },
  {
    title: 'Cassa e amministrazione',
    description: 'Pagamenti, movimenti, ricevute e rimborsi',
    items: [
      { href: '/mobile/pagamenti', title: 'Pagamenti da saldare', description: 'Registra saldi e metodi individuali', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-800' },
      { href: '/mobile/salda-ora', title: 'Salda ora', description: 'Registra un pagamento', icon: Banknote, tone: 'bg-lime-50 text-lime-800' },
      { href: '/mobile/cassa', title: 'Cassa e spese', description: 'Movimenti, filtri e saldi', icon: Wallet, tone: 'bg-amber-50 text-amber-900' },
      { href: '/mobile/cassa/ocr', title: 'Scansiona scontrino', description: 'Fotografa e leggi una spesa', icon: ScanLine, tone: 'bg-cyan-50 text-cyan-900' },
      { href: '/mobile/cassa/rimborsi', title: 'Anticipi e rimborsi capi', description: 'Spese anticipate e richieste', icon: Wallet, tone: 'bg-purple-50 text-purple-800' },
      { href: '/mobile/cassa/anticipi-capi', title: 'Restituzioni alla cassa', description: 'Quote da restituire e approvazioni', icon: Banknote, tone: 'bg-fuchsia-50 text-fuchsia-800' },
      { href: '/mobile/cassa/archivio', title: 'Archivio scontrini', description: 'Consulta ricevute e allegati', icon: FolderArchive, tone: 'bg-stone-50 text-stone-800' },
      { href: '/mobile/quote-mensili', title: 'Quote mensili', description: 'Gestione delle quote ricorrenti', icon: FileSpreadsheet, tone: 'bg-yellow-50 text-yellow-900' },
      { href: '/mobile/ricevute', title: 'Ricevute pagamenti', description: 'Genera e consulta ricevute', icon: FileText, tone: 'bg-rose-50 text-rose-800' },
      { href: '/mobile/censimento', title: 'Censimento', description: 'Quote e documentazione censimento', icon: ShieldCheck, tone: 'bg-red-50 text-red-800' },
      { href: '/mobile/report/bilancio-agesci', title: 'Bilancio AGESCI', description: 'Raccordo e riepiloghi contabili', icon: FileSpreadsheet, tone: 'bg-blue-50 text-blue-900' },
      { href: '/mobile/report', title: 'Bilancio e report', description: 'Report ed esportazioni', icon: FileSpreadsheet, tone: 'bg-indigo-50 text-indigo-800' },
    ],
  },
  {
    title: 'Documenti e organizzazione',
    description: 'Archivio, privacy, strumenti e impostazioni',
    items: [
      { href: '/mobile/archivio-documenti', title: 'Archivio documenti', description: 'Documenti annuali dei ragazzi', icon: FolderArchive, tone: 'bg-violet-50 text-violet-800' },
      { href: '/mobile/privacy', title: 'Documenti e privacy', description: 'Consensi e documentazione', icon: ShieldCheck, tone: 'bg-slate-100 text-slate-800' },
      { href: '/mobile/modelli-vuoti', title: 'Modelli vuoti', description: 'Moduli e documenti da compilare', icon: FileText, tone: 'bg-pink-50 text-pink-800' },
      { href: '/mobile/reminder', title: 'Reminder', description: 'Promemoria e scadenze', icon: Bell, tone: 'bg-orange-50 text-orange-800' },
      { href: '/mobile/strumenti-link', title: 'Strumenti e link', description: 'Collegamenti utili al reparto', icon: Globe, tone: 'bg-cyan-50 text-cyan-900' },
      { href: '/mobile/impostazioni', title: 'Impostazioni', description: 'Configurazione e gestione utenti', icon: Settings, tone: 'bg-slate-100 text-slate-800' },
    ],
  },
];

const rsActions = [
  { href: '/mobile/riunioni-reparto', title: 'Presenze riunioni', description: 'Consulta e registra presenze', icon: ClipboardCheck, tone: 'bg-blue-50 text-blue-800' },
  { href: '/mobile/buonacaccia', title: 'BuonaCaccia', description: 'Attività e informazioni', icon: Compass, tone: 'bg-emerald-50 text-emerald-800' },
  { href: '/mobile/cassa/rimborsi', title: 'I miei rimborsi', description: 'Consulta le tue richieste', icon: Wallet, tone: 'bg-amber-50 text-amber-900' },
  { href: '/mobile/cassa/anticipi-capi', title: 'Le mie restituzioni', description: 'Consulta le quote che ti riguardano', icon: Banknote, tone: 'bg-violet-50 text-violet-800' },
];

export default async function MobileHomePage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const user = data?.claims as { email?: string; app_metadata?: Record<string, unknown> } | undefined
  const role = user ? getAppRole(user, process.env.ADMIN_EMAILS || '') : null
  if (error || !user || !role) redirect('/login')
  const sections = (role === 'rs'
    ? [{ title: 'Area Rover e Scolte', description: 'Le funzioni disponibili per il tuo account', items: rsActions }]
    : staffSections).map(section => ({
      ...section,
      items: section.items.filter(item => item.href !== '/mobile/impostazioni' || role === 'admin'),
    })).filter(section => section.items.length > 0)

  return (
    <div className="space-y-6">
      <section className="relative isolate overflow-hidden rounded-[1.8rem] bg-gradient-to-br from-[#075477] via-[#003b5c] to-[#00243d] p-5 text-white shadow-xl shadow-sky-950/15 ring-1 ring-white/10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-48 w-48 rounded-full border-[24px] border-white/[0.06]" /><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ffcf58]">Gestionale di reparto</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">ScoutMaster, tutto il reparto in tasca.</h1>
        <p className="mt-2 max-w-sm text-sm leading-6 text-slate-200">Le funzioni del gestionale organizzate in schermate e schede facili da usare sul telefono.</p>
        <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-[#FFCF58]">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />Dati condivisi con il gestionale attuale
        </div>
      </section>

      <section className="space-y-6">
        {sections.map(section => (
          <section key={section.title}>
            <div className="mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{section.title}</p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">{section.description}</h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {section.items.map(({ href, title, description, icon: Icon, tone }) => (
                <Link key={href} href={href} className="group flex min-h-36 min-w-0 flex-col rounded-[1.35rem] border border-slate-200/80 bg-white p-4 shadow-[0_5px_18px_rgba(15,41,60,0.045)] transition duration-200 active:scale-[0.98] hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone}`}><Icon className="h-5 w-5" /></span>
                  <span className="mt-3 text-sm font-bold leading-tight text-slate-900">{title}</span>
                  <span className="mt-1 text-xs leading-5 text-slate-500">{description}</span>
                  <ArrowRight className="mt-auto ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-1" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </section>

      <section className="rounded-[1.35rem] border border-slate-200/80 bg-white p-4 shadow-[0_5px_18px_rgba(15,41,60,0.045)]">
        <p className="text-sm font-bold text-slate-900">Tutte le funzioni, sempre a portata di mano</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Le schermate mantengono le funzioni e i permessi del gestionale. La versione desktop resta separata e invariata.</p>
        <Link href="/" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#002B49]">Apri gestionale desktop <ArrowRight className="h-4 w-4" /></Link>
      </section>
    </div>
  )
}
