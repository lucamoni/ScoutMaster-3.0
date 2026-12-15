import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/anagrafica/page'

export default async function MobileAnagraficaPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
