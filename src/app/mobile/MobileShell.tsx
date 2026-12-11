'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Home,
  Menu,
  Users,
  Wallet,
  X,
  FileText,
  ScanLine,
  Banknote,
  ClipboardCheck,
  Compass,
} from 'lucide-react'
import { useState } from 'react'
import { LogoutButton } from '@/components/layout/LogoutButton'

type Props = {
  children: React.ReactNode
  userName: string
  isRS: boolean
}

const staffLinks = [
  { href: '/uscite', label: 'Presenze', icon: CalendarDays },
  { href: '/salda-ora', label: 'Pagamenti', icon: CheckCircle2 },
  { href: '/anagrafica', label: 'Ragazzi', icon: Users },
  { href: '/cassa', label: 'Cassa', icon: Wallet },
]

const rsLinks = [
  { href: '/riunioni-reparto', label: 'Presenze', icon: ClipboardCheck },
  { href: '/buonacaccia', label: 'BuonaCaccia', icon: Compass },
  { href: '/cassa/rimborsi', label: 'Rimborsi', icon: Wallet },
  { href: '/cassa/anticipi-capi', label: 'Restituzioni', icon: Banknote },
]

const moreLinks = [
  { href: '/ricevute', label: 'Ricevute pagamenti', icon: FileText },
  { href: '/cassa/ocr', label: 'Scansiona scontrino', icon: ScanLine },
  { href: '/cassa/anticipi-capi', label: 'Restituzioni capi', icon: Banknote },
  { href: '/', label: 'Versione desktop', icon: ArrowUpRight },
]

export function MobileShell({ children, userName, isRS }: Props) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const links = isRS ? rsLinks : staffLinks

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
          <Link href="/mobile" className="flex items-center gap-2.5" aria-label="ScoutMaster Mobile, home">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#002B49] text-sm font-black text-[#FFB81C]">S</span>
            <span className="leading-tight">
              <span className="block text-sm font-extrabold tracking-tight text-[#002B49]">ScoutMaster</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Mobile</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100"
            aria-label="Apri menu"
          >
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </header>

      <main className="mx-auto min-h-[calc(100dvh-8rem)] w-full max-w-xl px-4 pb-28 pt-5">
        {children}
      </main>

      <nav aria-label="Navigazione principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur">
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5">
          <Link href="/mobile" className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold ${pathname === '/mobile' ? 'text-[#002B49]' : 'text-slate-500'}`}>
            <Home className="h-5 w-5" />
            Home
          </Link>
          {links.slice(0, 3).map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${pathname === href || pathname.startsWith(`${href}/`) ? 'text-[#002B49]' : 'text-slate-500'}`}>
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate">{label}</span>
            </Link>
          ))}
          <button type="button" onClick={() => setMenuOpen(true)} className="flex flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-500">
            <Menu className="h-5 w-5" />
            Altro
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0" role="presentation" onClick={() => setMenuOpen(false)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Menu ScoutMaster"
            className="w-full max-w-xl rounded-t-3xl bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            onClick={event => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Menu</p>
                <p className="mt-1 text-lg font-bold text-[#002B49]">{userName}</p>
              </div>
              <button type="button" onClick={() => setMenuOpen(false)} aria-label="Chiudi menu" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(isRS ? [...rsLinks, ...moreLinks.filter(item => item.href === '/')] : moreLinks).map(({ href, label, icon: Icon }) => (
                <Link key={href + label} href={href} onClick={() => setMenuOpen(false)} className="flex min-h-14 items-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
                  <Icon className="h-5 w-5 shrink-0 text-[#002B49]" />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
            <Link href="/logout" className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-700">
              Esci da ScoutMaster
            </Link>
          </section>
        </div>
      )}
    </div>
  )
}
