import { createHash } from 'node:crypto'
import { requireApplicationUser } from '@/lib/security/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { failure, reply, sameOrigin } from '@/lib/issuedReceipts/server'
import { validateReceiptFile } from '@/lib/receipts'
import { getAppRole, getStaffRole } from '@/lib/security/roles'
import { canValidateReimbursement } from '@/lib/reimbursements/model'
import { advanceOptions, freshUser } from '@/lib/reimbursements/server'
import { parseStaffExpense } from '@/lib/staffAdvances/model'
import { listStaffShares } from '@/lib/staffAdvances/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    const canManage = canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')
    const isRS = getAppRole(user, process.env.ADMIN_EMAILS || '') === 'rs'
    const canRequest = !canManage && !isRS && !!getStaffRole(user, process.env.ADMIN_EMAILS || '')
    return reply({ shares: await listStaffShares(user), users: canManage ? await advanceOptions() : [], canManage, canRequest })
  } catch (error) { return failure(error) }
}

export async function POST(request: Request) {
  try {
    const user = await freshUser((await requireApplicationUser()).user)
    sameOrigin(request)
    if (!canValidateReimbursement(user, process.env.ADMIN_EMAILS || '')) return reply({ error: 'Solo admin e tesoriere possono registrare anticipi della cassa' }, 403)

    const isJSON = request.headers.get('content-type')?.includes('application/json') || false
    const body = isJSON ? await request.json() as Record<string, unknown> : null
    const form = isJSON ? null : await request.formData()
    const payload = isJSON
      ? (body?.metadata as Record<string, unknown> || {})
      : JSON.parse(String(form!.get('payload') || '{}'))
    if (payload.confirmed !== true) throw new Error('Conferma che la cassa abbia già pagato questa spesa')
    const data = parseStaffExpense(payload)
    const options = await advanceOptions()
    const creator = options.find(option => option.id === user.id)
    if (!creator) throw new Error('Account non abilitato')
    const shares = data.shares.map(share => {
      const staff = options.find(option => option.id === share.id)
      if (!staff) throw new Error('Scegli utenti attivi per le quote')
      return { id: staff.id, name: staff.name, quota: share.quota / 100 }
    })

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
        const listed = await db.storage.from('anticipi-capi').list(folder, { limit: 100, search: basename })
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
    const checkExisting = () => db.from('anticipi_capi').select('created_by,fingerprint,file_path').eq('id', data.id).maybeSingle()
    const existing = await checkExisting()
    if (existing.error) throw new Error('Impossibile verificare la spesa')
    if (existing.data) {
      if (existing.data.created_by === user.id && existing.data.fingerprint === fingerprint) {
        if (filePath && existing.data.file_path !== filePath) await db.storage.from('anticipi-capi').remove([filePath])
        return reply({ ok: true, id: data.id })
      }
      throw new Error('Spesa già salvata con dati diversi')
    }

    if (bytes && filePath) {
      const upload = await db.storage.from('anticipi-capi').upload(filePath, bytes, { contentType, upsert: false })
      if (upload.error) throw new Error('Allegato non salvato. Ricarica l’elenco prima di riprovare.')
    }
    const result = await db.rpc('create_staff_advance', {
      p_actor: user.id, p_actor_name: creator.name,
      p_expense: {
        id: data.id, anno: data.year, data: data.date, descrizione: data.description,
        importo: data.amount / 100, metodo: data.method, file_path: filePath,
        file_name: fileName, fingerprint,
      },
      p_shares: shares,
    })
    if (result.error) {
      const check = await checkExisting()
      if (check.data?.created_by === user.id && check.data.fingerprint === fingerprint) {
        if (filePath && check.data.file_path !== filePath) await db.storage.from('anticipi-capi').remove([filePath])
        return reply({ ok: true, id: data.id })
      }
      if (filePath && !check.error && !check.data) await db.storage.from('anticipi-capi').remove([filePath])
      throw new Error('Spesa non confermata: controlla che l’anno sia aperto e ricarica l’elenco prima di riprovare')
    }
    return reply({ ok: true, id: data.id }, 201)
  } catch (error) { return failure(error) }
}
