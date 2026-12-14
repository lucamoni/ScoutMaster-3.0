import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/modelli-vuoti/page'

export default async function MobileBlankModelsPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
