import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { authorizationErrorResponse, requireRole } from '@/lib/security/auth'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    await requireRole(['admin', 'tesoriere'])
    const url = new URL(request.url)
    const requestedLimit = Number(url.searchParams.get('limit') || 100)
    const limit = Number.isFinite(requestedLimit) ? Math.min(500, Math.max(1, Math.trunc(requestedLimit))) : 100
    const supabase = createAdminClient()
    let query = supabase.from('payment_audit_logs').select('*').order('created_at', { ascending: false }).limit(limit)

    const table = url.searchParams.get('table')
    if (table && ['ragazzi', 'ragazzi_anni', 'quote_mensili', 'partecipazioni_eventi', 'registro_spese', 'api_sync'].includes(table)) {
      query = query.eq('source_table', table)
    }
    const boyId = url.searchParams.get('ragazzo_id')
    if (boyId) query = query.eq('ragazzo_id', boyId)

    const { data, error } = await query
    if (error) throw error
    return NextResponse.json({ success: true, entries: data || [] })
  } catch (error: unknown) {
    const authResponse = authorizationErrorResponse(error)
    if (authResponse) return authResponse
    console.error('[PAYMENT AUDIT] Lettura storico non riuscita', error)
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Impossibile leggere lo storico' }, { status: 500 })
  }
}
