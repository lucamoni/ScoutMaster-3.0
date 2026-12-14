import { requireMobileStaff } from '../../requireMobileStaff'
import DashboardPage from '../../../(dashboard)/cassa/archivio/page'

type SearchParams = Promise<{ q?: string; from?: string; to?: string; page?: string }>

export default async function MobileReceiptArchivePage({ searchParams }: { searchParams: SearchParams }) {
  await requireMobileStaff()
  return <DashboardPage searchParams={searchParams} />
}
