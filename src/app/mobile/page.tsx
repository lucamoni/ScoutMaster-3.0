import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAppRole } from '@/lib/security/roles'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  ScanLine,
  Users,
  Wallet,
  Banknote,
  ClipboardCheck,
  Compass,
} from 'lucide-react'

const staffActions = [
  { href: '/mobile/presenze', title: 'Presenze e uscite', description: 'Gestisci eventi e partecipanti', icon: CalendarDays, tone: 'bg-blue-50 text-blue-800' },
  { href: '/mobile/pagamenti', title: 'Pagamenti', description: 'Registra quote e saldi', icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-800' },
  { href: '/anagrafica', title: 'Anagrafica', description: 'Ragazzi, contatti e documenti', icon: Users, tone: 'bg-violet-50 text-violet-800' },
  { href: '/cassa', title: 'Cassa e spese', description: 'Movimenti e situazione economica', icon: Wallet, tone: 'bg-amber-50 text-amber-900' },
  { href: '/cassa/ocr', title: 'Scansiona scontrino', description: 'Fotografa e registra una spesa', icon: ScanLine, tone: 'bg-cyan-50 text-cyan-900' },
  { href: '/ricevute', title: 'Ricevute', description: 'Consulta ricevute e versamenti', icon: FileText, tone: 'bg-rose-50 text-rose-800' },
]

const rsActions = [
  { href: '/riunioni-reparto', title: 'Presenze riunioni', description: 'Consulta e registra presenze', icon: ClipboardCheck, tone: 'bg-blue-50 text-blue-800' },
  { href: '/buonacaccia', title: 'BuonaCaccia', description: 'Attività e informazioni', icon: Compass, tone: 'bg-emerald-50 text-emerald-800' },
  { href: '/cassa/rimborsi', title: 'I miei rimborsi', description: 'Consulta le tue richieste', icon: Wallet, tone: 'bg-amber-50 text-amber-900' },
  { href: '/cassa/anticipi-capi', title: 'Le mie restituzioni', description: 'Consulta le quote che ti riguardano', icon: Banknote, tone: 'bg-violet-50 text-violet-800' },
]

export default async function MobileHomePage() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const user = data?.claims as { email?: string; app_metadata?: Record<string, unknown> } | undefined
  const role = user ? getAppRole(user, process.env.ADMIN_EMAILS || '') : null
  if (error || !user || !role) redirect('/login')
  const actions = role === 'rs' ? rsActions : staffActions

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-[#002B49] p-5 text-white shadow-lg shadow-blue-950/10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-200">Gestionale di reparto</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">ScoutMaster, più semplice sul telefono.</h1>
        <p className="mt-2 max-w-sm text-sm leading-6 text-slate-200">Accesso rapido alle attività quotidiane, con un'interfaccia pensata per lo smartphone.</p>
        <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-[#FFCF58]">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Dati condivisi con il gestionale attuale
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Accesso rapido</p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">Cosa devi fare?</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {actions.map(({ href, title, description, icon: Icon, tone }) => (
            <Link key={href} href={href} className="group flex min-h-36 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition active:scale-[0.98] hover:border-slate-300 hover:shadow-md">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-3 text-sm font-bold leading-tight text-slate-900">{title}</span>
              <span className="mt-1 text-xs leading-5 text-slate-500">{description}</span>
              <ArrowRight className="mt-auto ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-sm font-bold text-slate-900">Prima versione mobile</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Questa è la nuova area mobile isolata. I collegamenti aprono i moduli esistenti: nelle prossime fasi porteremo anche quelle schermate nella nuova interfaccia, senza duplicare dati o regole contabili.</p>
        <Link href="/" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#002B49]">
          Apri gestionale desktop <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  )
}
