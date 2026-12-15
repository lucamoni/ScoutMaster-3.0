import { requireMobileStaff } from '../requireMobileStaff'
import DashboardPage from '../../(dashboard)/censimento/page'

export default async function MobileCensusPage() {
  await requireMobileStaff()
  return <DashboardPage />
}
