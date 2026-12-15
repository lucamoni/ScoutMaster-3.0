import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/quote-mensili/page'

export default async function MobileMonthlyQuotesPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
