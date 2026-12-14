import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/impostazioni/page'

export default async function MobileSettingsPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
