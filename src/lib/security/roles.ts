export const STAFF_ROLES = ['admin', 'capo_unita', 'aiuto_capo_unita'] as const
export type StaffRole = typeof STAFF_ROLES[number]
export const RS_ROLE = 'rs' as const
export type AppRole = StaffRole | typeof RS_ROLE
export const APP_ROLES = [...STAFF_ROLES, RS_ROLE] as const
export const ROLE_LABELS: Record<AppRole, string> = { admin: 'ADMIN', capo_unita: 'CAPO UNITÀ', aiuto_capo_unita: 'AIUTO CAPO UNITÀ', rs: 'ROVER / SCOLTA (R/S)' }

type RoleUser = { email?: string; app_metadata?: Record<string, unknown>; banned_until?: string }
export function getStaffRole(user: RoleUser, adminEmails = ''): StaffRole | null {
  if (user.app_metadata?.disabled === true || (user.banned_until && new Date(user.banned_until).getTime() > Date.now())) return null
  const role = typeof user.app_metadata?.role === 'string' ? user.app_metadata.role.toLowerCase() : ''
  if (STAFF_ROLES.includes(role as StaffRole)) return role as StaffRole
  if (role === 'capo') return 'capo_unita'
  if (role === 'tesoriere' || role === 'tesoriere_unita') return 'aiuto_capo_unita'
  if (!role && user.email && adminEmails.split(',').some(email => email.trim().toLowerCase() === user.email!.toLowerCase())) return 'admin'
  return null
}
export function getAppRole(user: RoleUser, adminEmails = ''): AppRole | null {
  if (user.app_metadata?.disabled === true || (user.banned_until && new Date(user.banned_until).getTime() > Date.now())) return null
  if (typeof user.app_metadata?.role === 'string' && user.app_metadata.role.toLowerCase() === RS_ROLE) return RS_ROLE
  return getStaffRole(user, adminEmails)
}
export const isRSUser = (user: RoleUser) => user.app_metadata?.role === RS_ROLE
export const isRsUser = isRSUser
export const canManageSystem = (role: StaffRole | null) => role === 'admin' || role === 'capo_unita'
export function hasTreasurerQualification(user: RoleUser, adminEmails = '') {
  if (!getStaffRole(user, adminEmails)) return false
  if (typeof user.app_metadata?.treasurer === 'boolean') return user.app_metadata.treasurer
  return typeof user.app_metadata?.role === 'string' && user.app_metadata.role.toLowerCase() === 'tesoriere_unita'
}
export function canManageReceiptIssuer(user: RoleUser, adminEmails = '') {
  return canManageSystem(getStaffRole(user, adminEmails)) || hasTreasurerQualification(user, adminEmails)
}
export function roleAllowed(role: StaffRole | null, allowed: string[]) {
  return canManageSystem(role) || (!!role && (allowed.includes(role) || allowed.includes('capo') || allowed.includes('tesoriere')))
}
