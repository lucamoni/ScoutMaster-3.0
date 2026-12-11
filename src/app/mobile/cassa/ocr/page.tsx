import { redirect } from 'next/navigation'

export default function MobileReceiptScannerPage() {
  redirect('/mobile/cassa?scan=true')
}
