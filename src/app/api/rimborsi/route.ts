import { createHash } from 'node:crypto'
import { requireApplicationUser } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { failure, reply, sameOrigin } from '@/lib/issuedReceipts/server'
import { validateReceiptFile } from '@/lib/receipts'
import { parseRequest, canValidateReimbursement } from '@/lib/reimbursements/model'
import { getAppRole } from '@/lib/security/roles'
import { freshUser, staffOptions, listRequests } from '@/lib/reimbursements/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    const canManage = canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')
    const isRS = getAppRole(user, process.env.ADMIN_EMAILS || '') === 'rs'
    return reply({
      requests: await listRequests(user),
      users: canManage ? await staffOptions() : [],
      canValidate: canManage,
    })
  } catch (error) { return failure(error) }
}

export async function POST(request: Request) {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    sameOrigin(request)
    const isJSON = request.headers.get('content-type')?.includes('application/json') || false
    const body = isJSON ? await request.json() as Record<string, unknown> : null
    const form = isJSON ? null : await request.formData()
    const canManage = canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')
    const isRS = getAppRole(user, process.env.ADMIN_EMAILS || '') === 'rs'
    const source = isJSON
      ? (body?.metadata as Record<string, unknown> || {})
      : Object.fromEntries(form!.entries())
    const data = parseRequest({ ...source, beneficiary: canManage ? source.beneficiary : user.id })
    const options = canManage ? await staffOptions() : []
    const ownName = typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()
      ? user.user_metadata.name.trim() : user.email || (isRS ? 'Utente R/S' : 'Utente')
    const beneficiary = canManage
      ? options.find(option => option.id === data.beneficiary)
      : { id: user.id, name: ownName }
    if (!beneficiary) throw new Error('Scegli un utente attivo per il rimborso')
    if (!canManage && data.beneficiary !== user.id) throw new Error('Puoi inserire richieste di rimborso soltanto per te')

    const creatorName = ownName
    const db = createAdminClient()
    const file = isJSON ? null : form!.get('file')
    let bytes: Uint8Array | null = null
    let contentType = ''
    let fileName: string | null = null
    let filePath: string | null = null

    if (isJSON) {
      fileName = typeof body?.fileName === 'string' ? body.fileName.slice(0, 160) : null
      filePath = typeof body?.filePath === 'string' ? body.filePath : null
      if (filePath) {
        if (!fileName || !filePath.startsWith(`${user.id}/${data.id}/`) || filePath.includes('..')) throw new Error('Percorso allegato non valido')
        const folder = `${user.id}/${data.id}`
        const basename = filePath.slice(folder.length + 1)
        const listed = await db.storage.from('rimborsi').list(folder, { limit: 100, search: basename })
        if (listed.error || !listed.data?.some(item => item.name === basename)) throw new Error('Allegato non trovato nello spazio privato')
      } else if (fileName) throw new Error('Percorso allegato mancante')
    } else if (file instanceof File && file.size) {
      contentType = validateReceiptFile(file)
      if (file.size > 3145728) throw new Error('Allegato troppo grande: usa il nuovo caricamento fino a 10 MB')
      bytes = new Uint8Array(await file.arrayBuffer())
      fileName = file.name.slice(0, 160)
      filePath = `${user.id}/${data.id}/${fileName.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g, '_')}`
    }

    const fingerprint = createHash('sha256')
      .update(JSON.stringify(data)).update(fileName || '')
      .update(isJSON ? String(body?.fileSize || '') : filePath || '').update(bytes || '').digest('hex')
    const { data: existing, error: readError } = await db.from('rimborsi')
      .select('created_by,fingerprint,file_path').eq('id', data.id).maybeSingle()
    if (readError) throw new Error('Impossibile verificare la richiesta')
    if (existing) {
      if (existing.created_by === user.id && existing.fingerprint === fingerprint) {
        if (filePath && existing.file_path !== filePath) await db.storage.from('rimborsi').remove([filePath])
        return reply({ ok: true, id: data.id })
      }
      throw new Error('Richiesta già salvata: ricarica la pagina per inserirne una nuova')
    }

    if (bytes && filePath) {
      const { error } = await db.storage.from('rimborsi').upload(filePath, bytes, { contentType, upsert: false })
      if (error) throw new Error('Allegato non salvato. Riprova senza chiudere la finestra.')
    }
    const { error } = await db.from('rimborsi').insert({
      id: data.id, created_by: user.id, created_by_name: creatorName,
      beneficiary_id: beneficiary.id, beneficiary_name: beneficiary.name,
      anno_scout: data.year, data_spesa: data.date, importo: data.amount,
      categoria: data.category, momento_anno: data.period, note: data.note,
      file_path: filePath, file_name: fileName, fingerprint,
    })
    if (error) {
      const check = await db.from('rimborsi').select('created_by,fingerprint,file_path').eq('id', data.id).maybeSingle()
      if (check.data?.created_by === user.id && check.data.fingerprint === fingerprint) {
        if (filePath && check.data.file_path !== filePath) await db.storage.from('rimborsi').remove([filePath])
        return reply({ ok: true, id: data.id })
      }
      if (filePath && !check.error && !check.data) await db.storage.from('rimborsi').remove([filePath])
      throw new Error('Richiesta non confermata: ricarica l’elenco prima di riprovare')
    }
    return reply({ ok: true, id: data.id }, 201)
  } catch (error) { return failure(error) }
}
