import { authorizationErrorResponse, requireAuthenticatedUser } from '@/lib/security/auth'
import { getAnnualBoy } from '@/lib/annualRoster/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { documentYear } from '@/lib/annualDocumentsModel'

export const dynamic = 'force-dynamic'
const BUCKET = 'documenti-annuali'
const MAX_FILE_SIZE = 10 * 1024 * 1024
const MIME_EXTENSIONS: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'image/heic': ['heic'],
  'image/heif': ['heif'],
}
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
async function ensurePrivateBucket() {
  const storage = createAdminClient().storage
  const options = { public: false, fileSizeLimit: '10MB', allowedMimeTypes: Object.keys(MIME_EXTENSIONS) }
  const { error: createError } = await storage.createBucket(BUCKET, options)
  if (createError) {
    if (!/already exists|duplicate/i.test(createError.message)) throw createError
    const { error: updateError } = await storage.updateBucket(BUCKET, options)
    if (updateError) throw updateError
  }
}
function sameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin)) throw new Error('Richiesta non consentita')
}
async function readBody(request: Request) {
  const body = await request.json()
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Dati caricamento non validi')
  return body as Record<string, unknown>
}
function failure(error: unknown) {
  const auth = authorizationErrorResponse(error)
  if (auth) return auth
  return reply({ error: error instanceof Error ? error.message : 'Caricamento non riuscito' }, 400)
}

export async function POST(request: Request) {
  try {
    await requireAuthenticatedUser()
    sameOrigin(request)
    const body = await readBody(request)
    const year = documentYear(body.year)
    const boyId = typeof body.boyId === 'string' ? body.boyId : ''
    const fileName = typeof body.fileName === 'string' ? body.fileName : ''
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : ''
    const size = Number(body.size)
    const extension = fileName.split('.').pop()?.toLowerCase() || ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boyId)) throw new Error('Ragazzo non valido')
    if (!await getAnnualBoy(year, boyId)) throw new Error('Il ragazzo non è presente nell’anno scout selezionato')
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) throw new Error('Il documento deve avere una dimensione massima di 10 MB')
    if (!MIME_EXTENSIONS[mimeType]?.includes(extension)) throw new Error('Formato non supportato: scegli un PDF o un’immagine')
    await ensurePrivateBucket()
    const path = `${year}/${boyId}/${crypto.randomUUID()}.${extension}`
    const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path, { upsert: false })
    if (error || !data?.token) throw error || new Error('Impossibile preparare il caricamento')
    return reply({ path, token: data.token, signedUrl: data.signedUrl })
  } catch (error) { return failure(error) }
}

export async function DELETE(request: Request) {
  try {
    await requireAuthenticatedUser()
    sameOrigin(request)
    const body = await readBody(request)
    const year = documentYear(body.year)
    const boyId = typeof body.boyId === 'string' ? body.boyId : ''
    const path = typeof body.path === 'string' ? body.path : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(boyId) || !path.startsWith(`${year}/${boyId}/`) || path.includes('..')) throw new Error('Percorso documento non valido')
    if (!await getAnnualBoy(year, boyId)) throw new Error('Il ragazzo non è presente nell’anno scout selezionato')
    const db = createAdminClient()
    const { data: linked, error: lookupError } = await db.from('documenti_annuali').select('id').eq('anno_scout', year).eq('kind', 'file').eq('file_url', `storage://${BUCKET}/${path}`).maybeSingle()
    if (lookupError) throw lookupError
    if (linked) throw new Error('Documento già collegato all’archivio: non può essere eliminato da questa operazione')
    const { error } = await db.storage.from(BUCKET).remove([path])
    if (error) throw error
    return reply({ ok: true })
  } catch (error) { return failure(error) }
}
