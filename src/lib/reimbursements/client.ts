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
  let attachment: { path: string; fileName: string } | null = null
  try {
    if (file) attachment = await uploadPrivateAttachment('reimbursement', input.id, input as unknown as Record<string, unknown>, file)
    const response = await fetch('/api/rimborsi', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: input, filePath: attachment?.path || null, fileName: attachment?.fileName || null })
    })
    if (response.redirected) throw Error('Accedi di nuovo prima di salvare la richiesta.')
    const result = await response.json()
    if (!response.ok) throw Error(result.error || 'Richiesta non salvata')
    return result as { ok: true; id: string }
  } catch (error) {
    if (attachment) {
      try { await cleanupPrivateAttachment('reimbursement', input.id, attachment.path) }
      catch (cleanupError) { console.error('Allegato rimborso da verificare dopo errore di salvataggio:', cleanupError) }
    }
    throw error
  }
}

// The two destinations are mutually exclusive: personal advances never call the ledger writer.
export async function saveExpenseEntry<T>(funding: ExpenseFunding, movement: () => Promise<T>, advance: () => Promise<{ ok: true; id: string }>) {
  if (funding === 'PERSONAL') return { kind: 'advance' as const, request: await advance() }
  if (funding !== 'UNIT') throw Error('Scegli chi ha pagato: reparto oppure utente da rimborsare.')
  return { kind: 'movement' as const, movement: await movement() }
}
