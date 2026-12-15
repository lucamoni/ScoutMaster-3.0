import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAppRole } from '@/lib/security/roles'

type MobileClaims = {
  email?: string
  app_metadata?: Record<string, unknown>
}

export async function requireMobileStaff() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims as MobileClaims | undefined
  const role = claims ? getAppRole(claims, process.env.ADMIN_EMAILS || '') : null

  if (error || !claims || !role) redirect('/login')
  if (role === 'rs') redirect('/mobile')
}
