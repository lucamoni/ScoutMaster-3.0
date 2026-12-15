import { requireApplicationUser } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { failure, reply, sameOrigin } from '@/lib/issuedReceipts/server'
import { freshUser } from '@/lib/reimbursements/server'
import { canValidateReimbursement, parseRequest, validId } from '@/lib/reimbursements/model'
import { parseStaffExpense } from '@/lib/staffAdvances/model'
import { getAppRole } from '@/lib/security/roles'
import { validateReceiptFile } from '@/lib/receipts'

export const dynamic = 'force-dynamic'
const MAX_BYTES = 10 * 1024 * 1024
const BUCKETS = { reimbursement: 'rimborsi', staff_advance: 'anticipi-capi' } as const
const replyNoCache = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

async function ensureBucket(bucket: string) {
  const storage = createAdminClient().storage
  const options = { public: false, fileSizeLimit: '10MB', allowedMimeTypes: ['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain','application/vnd.ms-excel'] }
  const { data, error: listError } = await storage.listBuckets()
  if (listError) throw listError
  if (data.some(item => item.name === bucket)) {
    const { error } = await storage.updateBucket(bucket, options)
    if (error) throw error
  } else {
    const { error } = await storage.createBucket(bucket, options)
    if (error && !/already exists|duplicate/i.test(error.message)) throw error
  }
}

export async function POST(request: Request) {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    sameOrigin(request)
    const body = await request.json() as Record<string, unknown>
    const kind = body.kind
    if (kind !== 'reimbursement' && kind !== 'staff_advance') throw new Error('Tipo allegato non valido')
    const id = validId(body.id)
    const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0,160) : ''
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : ''
    const size = Number(body.size)
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BYTES) throw new Error('Il documento deve avere una dimensione massima di 10 MB')
    const contentType = validateReceiptFile({ name: fileName, type: mimeType, size })
    const role = getAppRole(user, process.env.ADMIN_EMAILS || '')
    if (kind === 'staff_advance' && !canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')) throw new Error('Solo admin e tesoriere possono registrare spese dei capi')
    if (kind === 'reimbursement') {
      const input = body.metadata && typeof body.metadata === 'object' ? body.metadata as Record<string, unknown> : {}
      const canManage = canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')
      const parsed = parseRequest({ ...input, beneficiary: canManage ? input.beneficiary : user.id })
      if (!canManage && parsed.beneficiary !== user.id) throw new Error('Puoi caricare allegati soltanto per richieste intestate a te')
    } else {
      const payload = body.metadata && typeof body.metadata === 'object' ? body.metadata as Record<string, unknown> : {}
      if (payload.confirmed !== true) throw new Error('Conferma che la cassa abbia già pagato questa spesa')
      parseStaffExpense(payload)
    }
    const bucket = BUCKETS[kind]
    await ensureBucket(bucket)
    const safeName = fileName.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g, '_')
    const path = `${user.id}/${id}/${crypto.randomUUID()}-${safeName}`
    const { data, error } = await createAdminClient().storage.from(bucket).createSignedUploadUrl(path, { upsert: false })
    if (error || !data?.token) throw error || new Error('Impossibile preparare il caricamento')
    return replyNoCache({ path, token: data.token, bucket, contentType })
  } catch (error) { return failure(error) }
}

export async function DELETE(request: Request) {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    sameOrigin(request)
    const body = await request.json() as Record<string, unknown>
    const kind = body.kind
    if (kind !== 'reimbursement' && kind !== 'staff_advance') throw new Error('Tipo allegato non valido')
    if (kind === 'staff_advance' && !canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')) throw new Error('Operazione non consentita')
    const id = validId(body.id)
    const path = typeof body.path === 'string' ? body.path : ''
    if (!path.startsWith(`${user.id}/${id}/`) || path.includes('..')) throw new Error('Percorso allegato non valido')
    const db = createAdminClient()
    const linked = kind === 'reimbursement'
      ? await db.from('rimborsi').select('file_path').eq('id', id).maybeSingle()
      : await db.from('anticipi_capi').select('file_path').eq('id', id).maybeSingle()
    if (linked.error) throw linked.error
    if (linked.data?.file_path === path) throw new Error('Allegato già collegato a una richiesta salvata: non può essere eliminato da questa operazione')
    const { error } = await db.storage.from(BUCKETS[kind]).remove([path])
    if (error) throw error
    return replyNoCache({ ok: true })
  } catch (error) { return failure(error) }
}
