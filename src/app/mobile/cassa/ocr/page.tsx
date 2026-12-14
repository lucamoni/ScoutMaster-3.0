import { redirect } from 'next/navigation'
import { requireMobileStaff } from '../../requireMobileStaff'

export default async function MobileReceiptScannerPage() {
  await requireMobileStaff()
  redirect('/mobile/cassa?scan=true')
}
