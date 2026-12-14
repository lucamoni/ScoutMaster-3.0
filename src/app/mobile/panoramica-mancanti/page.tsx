import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/panoramica-mancanti/page'

export default async function MobileMissingOverviewPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
