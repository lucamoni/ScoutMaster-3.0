import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/report/page'

export default async function MobileReportPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
