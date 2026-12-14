'use client'

import { createClient } from '@/lib/supabase/client'
import { imageForRecognition } from '@/lib/ocr/receipt'

export type PrivateAttachmentKind = 'reimbursement' | 'staff_advance'

export async function uploadPrivateAttachment(kind: PrivateAttachmentKind, id: string, metadata: Record<string, unknown>, source: File) {
  let file = source
  if (source.type.startsWith('image/')) {
    // Attachment upload must still work when browser cannot decode HEIC or another image format.
    // OCR compression is optional here; preserve original file if conversion fails.
    try {
      const blob = await imageForRecognition(source, 2200)
      if (blob !== source) file = new File([blob], blob.type === 'image/jpeg' ? source.name.replace(/\.[^.]+$/, '') + '.jpg' : source.name, { type: blob.type })
    } catch {
      file = source
    }
  }
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('Il documento deve avere una dimensione massima di 10 MB')
  const prepared = await fetch('/api/private-attachments/upload-url', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, id, metadata, fileName: file.name, mimeType: file.type, size: file.size })
  })
  const signed = await prepared.json()
  if (!prepared.ok) throw new Error(signed.error || 'Impossibile preparare il caricamento')
  try {
    const { error } = await createClient().storage.from(signed.bucket).uploadToSignedUrl(signed.path, signed.token, file, { contentType: signed.contentType, upsert: false })
    if (error) throw new Error('Caricamento allegato non riuscito: ' + error.message)
  } catch (error) {
    await cleanupPrivateAttachment(kind, id, signed.path).catch(cleanupError => console.error('Pulizia upload incompleto non riuscita:', cleanupError))
    throw error
  }
  return { path: signed.path, fileName: file.name, size: file.size }
}

export async function cleanupPrivateAttachment(kind: PrivateAttachmentKind, id: string, path: string) {
  const response = await fetch('/api/private-attachments/upload-url', {
    method: 'DELETE', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, id, path })
  })
  if (!response.ok) throw new Error('Pulizia allegato incompleto non riuscita')
}
