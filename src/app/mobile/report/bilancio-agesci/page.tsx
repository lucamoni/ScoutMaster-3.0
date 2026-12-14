import { requireMobileStaff } from '../../requireMobileStaff'
import DashboardPage from '../../../(dashboard)/report/bilancio-agesci/page'

export default async function MobileAgesciReportPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
