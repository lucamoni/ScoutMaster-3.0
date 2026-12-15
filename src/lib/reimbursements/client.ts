'use client'

import { uploadPrivateAttachment, cleanupPrivateAttachment } from '@/lib/privateAttachments/client'
import { parseRequest } from './model'

export type ExpenseFunding = '' | 'UNIT' | 'PERSONAL'
export type ReimbursementInput = {
  id: string; year: string; beneficiary: string; date: string; amount: string;
  category: string; period: string; note: string;
}

export async function submitReimbursement(input: ReimbursementInput, file: File | null) {
  parseRequest(input)
  const attachment = file ? await uploadPrivateAttachment('reimbursement', input.id, input as unknown as Record<string, unknown>, file) : null
  let response: Response
  try {
    response = await fetch('/api/rimborsi', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: input, filePath: attachment?.path || null, fileName: attachment?.fileName || null, fileSize: attachment?.size || 0 })
    })
  } catch (error) {
    if (attachment) await cleanupPrivateAttachment('reimbursement', input.id, attachment.path).catch(cleanupError => console.error('Verifica pulizia allegato rimborso non riuscita:', cleanupError))
    throw error
  }
  if (response.redirected) {
    if (attachment) await cleanupPrivateAttachment('reimbursement', input.id, attachment.path).catch(error => console.error('Pulizia allegato rimborso non riuscita:', error))
    throw Error('Accedi di nuovo prima di salvare la richiesta.')
  }
  const result = await response.json()
  if (!response.ok) {
    if (attachment) await cleanupPrivateAttachment('reimbursement', input.id, attachment.path).catch(error => console.error('Pulizia allegato rimborso non riuscita:', error))
    throw Error(result.error || 'Richiesta non salvata')
  }
  return result as { ok: true; id: string }
}

// The two destinations are mutually exclusive: personal advances never call the ledger writer.
export async function saveExpenseEntry<T>(funding: ExpenseFunding, movement: () => Promise<T>, advance: () => Promise<{ ok: true; id: string }>) {
  if (funding === 'PERSONAL') return { kind: 'advance' as const, request: await advance() }
  if (funding !== 'UNIT') throw Error('Scegli chi ha pagato: reparto oppure utente da rimborsare.')
  return { kind: 'movement' as const, movement: await movement() }
}
