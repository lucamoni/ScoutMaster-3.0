import { requireApplicationUser } from '@/lib/security/auth'
import { advanceOptions, freshUser } from '@/lib/reimbursements/server'
import { canValidateReimbursement } from '@/lib/reimbursements/model'
import { getAppRole } from '@/lib/security/roles'
import { listStaffShares } from '@/lib/staffAdvances/server'
import { getWorkingYear } from '@/lib/workingYear'
import StaffAdvancesClient from './StaffAdvancesClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Spese dei capi da recuperare | ScoutMaster 3.0' }

export default async function Page() {
  const user = await freshUser((await requireApplicationUser()).user)
  const canManage = canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')
  const [year, users, result] = await Promise.all([
    getWorkingYear(),
    canManage ? advanceOptions() : Promise.resolve([]),
    listStaffShares(user).then(shares => ({ shares, error: '' })).catch(() => ({ shares: [], error: 'Impossibile leggere le quote da restituire. Riprova aggiornando la pagina.' })),
  ])
  const isRS=getAppRole(user,process.env.ADMIN_EMAILS||'')==='rs'
  const canRequest=!canManage&&!isRS
  return <StaffAdvancesClient key={year} year={year} canManage={canManage} canReturn={canManage} canRequest={canRequest} users={users} initialShares={result.shares} initialError={result.error} />
}
