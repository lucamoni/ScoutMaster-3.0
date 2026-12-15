import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/panoramica/page'

export default async function MobileOverviewPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
