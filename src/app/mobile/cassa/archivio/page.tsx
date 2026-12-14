import { requireMobileStaff } from '../../requireMobileStaff'
import DashboardPage from '../../../(dashboard)/cassa/archivio/page'

export default async function MobileReceiptArchivePage() {
  await requireMobileStaff()
  return <DashboardPage />
}
