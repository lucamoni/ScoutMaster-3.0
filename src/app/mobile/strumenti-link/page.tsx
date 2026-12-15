import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/strumenti-link/page'

export default async function MobileToolsLinksPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
