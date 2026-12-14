import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { canManageSystem, getAppRole, getStaffRole } from '@/lib/security/roles'
import { MobileShell } from './MobileShell'
import './mobile.css'

export const metadata: Metadata = {
  title: 'ScoutMaster Mobile',
  description: 'Interfaccia mobile di ScoutMaster 3.0',
  manifest: '/manifest-mobile.json',
  appleWebApp: { capable: true, title: 'ScoutMaster', statusBarStyle: 'black-translucent' },
}

type AuthClaims = {
  email?: string
  app_metadata?: Record<string, unknown>
  user_metadata?: Record<string, unknown>
}

export default async function MobileLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const user = data?.claims as AuthClaims | undefined
  const role = user ? getAppRole(user, process.env.ADMIN_EMAILS || '') : null

  if (error || !user || !role) redirect('/login')

  const metadataName = user.user_metadata?.name
  const userName = typeof metadataName === 'string' && metadataName.trim()
    ? metadataName.trim()
    : typeof user.email === 'string'
      ? user.email.split('@')[0]
      : 'Utente'

  return (
    <MobileShell
      userName={userName}
      isRS={role === 'rs'}
      canManageSettings={canManageSystem(getStaffRole(user, process.env.ADMIN_EMAILS || ''))}
    >
      {children}
    </MobileShell>
  )
}
