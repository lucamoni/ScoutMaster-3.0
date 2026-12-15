import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/salda-ora/page'

export default async function MobileSettleNowPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
