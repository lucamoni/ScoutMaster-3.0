import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/reminder/page'

export default async function MobileReminderPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
