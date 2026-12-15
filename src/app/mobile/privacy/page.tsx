import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/privacy/page'

export default async function MobilePrivacyPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
