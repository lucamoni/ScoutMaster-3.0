'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowUpRight, CalendarDays, CheckCircle2, Home, Menu, Users, Wallet,
  X, FileText, Banknote, ClipboardCheck, Compass, LayoutDashboard,
  AlertTriangle, FileSpreadsheet, ShieldCheck, FolderArchive, Bell,
  Settings, Download, Globe, ScanLine,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { LogoutButton } from '@/components/layout/LogoutButton'

type Props = {
  children: React.ReactNode
  userName: string
  isRS: boolean
  canManageSettings: boolean
}

type NavItem = { href: string; label: string; icon: typeof Home }
type NavGroup = { label: string; items: NavItem[] }

const item = (href: string, label: string, icon: typeof Home): NavItem => ({ href, label, icon })

export function MobileShell({ children, userName, isRS, canManageSettings }: Props) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const groups: NavGroup[] = isRS ? [
    { label: 'Area Rover e Scolte', items: [
      item('/mobile/riunioni-reparto', 'Presenze riunioni', ClipboardCheck),
      item('/mobile/buonacaccia', 'BuonaCaccia R/S', Compass),
      item('/mobile/cassa/rimborsi', 'I miei rimborsi', Wallet),
      item('/mobile/cassa/anticipi-capi', 'Da restituire alla cassa', Banknote),
    ] },
  ] : [
    { label: 'Reparto', items: [
      item('/mobile', 'Home', LayoutDashboard),
      item('/mobile/anagrafica', 'Anagrafica', Users),
      item('/mobile/panoramica', 'Panoramica reparto', LayoutDashboard),
      item('/mobile/presenze', 'Presenze & Uscite', CalendarDays),
      item('/mobile/riunioni-reparto', 'Presenze riunioni', ClipboardCheck),
      item('/mobile/panoramica-mancanti', 'Panoramica mancanti', AlertTriangle),
      item('/mobile/buonacaccia', 'BuonaCaccia', Compass),
    ] },
    { label: 'Cassa e pagamenti', items: [
      item('/mobile/pagamenti', 'Pagamenti da saldare', CheckCircle2),
      item('/mobile/salda-ora', 'Salda ora', Banknote),
      item('/mobile/cassa', 'Cassa & Spese', Wallet),
      item('/mobile/cassa/ocr', 'Scansiona scontrino', ScanLine),
      item('/mobile/cassa/rimborsi', 'Spese anticipate e rimborsi', Wallet),
      item('/mobile/cassa/anticipi-capi', 'Da restituire alla cassa', Banknote),
      item('/mobile/cassa/archivio', 'Archivio scontrini e file', FolderArchive),
      item('/mobile/quote-mensili', 'Quote mensili', FileSpreadsheet),
      item('/mobile/ricevute', 'Ricevute pagamenti', FileText),
      item('/mobile/censimento', 'Censimento', ShieldCheck),
    ] },
    { label: 'Documenti', items: [
      item('/mobile/privacy', 'Documenti & Privacy', FileText),
      item('/mobile/modelli-vuoti', 'Modelli vuoti', FileText),
      item('/mobile/archivio-documenti', 'Archivio documenti', FolderArchive),
    ] },
    { label: 'Organizzazione', items: [
      item('/mobile/strumenti-link', 'Strumenti & Link', Globe),
      item('/mobile/report/bilancio-agesci', 'Raccordo Bilancio AGESCI', FileSpreadsheet),
      item('/mobile/report', 'Report completi', Download),
      item('/mobile/reminder', 'Reminder', Bell),
      ...(canManageSettings ? [item('/mobile/impostazioni', 'Impostazioni', Settings)] : []),
    ] },
  ]

  const primary = isRS
    ? groups[0].items.slice(0, 3)
    : [
        item('/mobile/presenze', 'Presenze', CalendarDays),
        item('/mobile/pagamenti', 'Pagamenti', CheckCircle2),
        item('/mobile/cassa', 'Cassa', Wallet),
      ]

  const isActive = (href: string) => href === '/mobile'
    ? pathname === '/mobile'
    : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <div className="mobile-app min-h-dvh bg-slate-50 text-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 shadow-[0_4px_18px_rgba(15,41,60,0.04)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link href="/mobile" className="flex items-center gap-2.5" aria-label="ScoutMaster Mobile, home">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#064568] to-[#002B49] text-sm font-black text-[#FFB81C] shadow-lg shadow-sky-950/15 ring-1 ring-white/15">S</span>
            <span className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight text-[#002B49]">ScoutMaster</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Area mobile</span>
            </span>
          </Link>
          <button type="button" onClick={() => setMenuOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50" aria-label="Apri menu" aria-expanded={menuOpen}>
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </header>

      <main className="mx-auto min-h-[calc(100dvh-8rem)] w-full max-w-3xl px-3 pb-28 pt-4 sm:px-4">
        {children}
      </main>

      <nav aria-label="Navigazione principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_rgba(15,41,60,0.09)] backdrop-blur-xl">
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5">
          <Link href="/mobile" aria-current={pathname === '/mobile' ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold ${pathname === '/mobile' ? 'text-[#002B49]' : 'text-slate-500'}`}>
            <span className="mobile-nav-icon"><Home className="h-5 w-5" /></span><span>Home</span>
          </Link>
          {primary.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${isActive(href) ? 'text-[#002B49]' : 'text-slate-500'}`}>
              <span className="mobile-nav-icon"><Icon className="h-5 w-5" /></span><span className="max-w-full truncate">{label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMenuOpen(true)} className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-500">
            <span className="mobile-nav-icon"><Menu className="h-5 w-5" /></span><span>Altro</span>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50" role="presentation" onClick={() => setMenuOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Menu ScoutMaster" className="flex max-h-[82dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl" onClick={event => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between px-1">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Menu completo</p>
                <p className="mt-1 text-lg font-bold text-[#002B49]">{userName}</p>
              </div>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Chiudi menu" className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 pb-2">
              {groups.map(group => (
                <section key={group.label}>
                  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{group.label}</h2>
                  <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
                    {group.items.map(({ href, label, icon: Icon }) => (
                      <Link key={href} href={href} onClick={() => setMenuOpen(false)} aria-current={isActive(href) ? 'page' : undefined} className={`flex min-h-14 items-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition ${isActive(href) ? 'border-[#002B49] bg-sky-50 text-[#002B49]' : 'border-slate-200 text-slate-800 hover:bg-slate-50'}`}>
                        <Icon className="h-5 w-5 shrink-0 text-[#002B49]" /><span>{label}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3">
              <Link href="/" onClick={() => setMenuOpen(false)} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700">
                <ArrowUpRight className="h-4 w-4" />Versione desktop
              </Link>
              <div className="flex-1 rounded-xl bg-[#002B49] p-1"><LogoutButton /></div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
