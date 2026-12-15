import { requireAuthenticatedUser, getUserRole } from '@/lib/security/auth'
import { requireMobileStaff } from '../requireMobileStaff'
import { getWorkingYear } from '@/lib/workingYear'
import { canManageReceiptIssuer, canManageSystem } from '@/lib/security/roles'
import ReceiptsClient from '@/app/(dashboard)/ricevute/ReceiptsClient'

export const dynamic = 'force-dynamic'

export default async function MobileReceiptsPage() {
  await requireMobileStaff()
  const user = await requireAuthenticatedUser()
  const role = getUserRole(user)
  const year = await getWorkingYear()

  return (
    <div className="w-full">
      <ReceiptsClient
        key={year}
        year={year}
        canSign={canManageReceiptIssuer(user, process.env.ADMIN_EMAILS || '')}
        canConnect={canManageSystem(role)}
      />
    </div>
  )
}
