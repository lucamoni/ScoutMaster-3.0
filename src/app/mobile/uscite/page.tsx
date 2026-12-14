import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/uscite/page'

export default async function MobileOutingsPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
