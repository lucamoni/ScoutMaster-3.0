import { validWorkingYear } from '@/lib/utils/workingYear'

export type AnnualDocumentKind = 'custom' | 'file'
export type AnnualDocumentRecord = { anno_scout: string; kind: AnnualDocumentKind; id: string; dati: unknown }
export type CustomAnnualDocument = { ragazzo_id: string; doc_id: string; titolo: string; consegnato: boolean; scadenza?: string | null; validita_tipo?: DocumentValidity | null; validita_dal?: string | null; validita_al?: string | null; anno_scout?: string | null }
export type DocumentValidity = 'annual' | 'range' | 'forever'
export type ArchivedAnnualDocument = { id: string; ragazzo_id: string; ragazzo_nome: string; titolo_documento: string; tipo_documento: string; file_name: string; file_url: string; mime_type: string; created_at: string; anno_scout?: string | null; validita_tipo?: DocumentValidity | null; validita_dal?: string | null; validita_al?: string | null; evento_id?: string | null; tipo_evento?: 'CI' | 'CE' | null; importo_pagato?: number | null; metodo_pagamento?: 'Contanti' | 'Bonifico' | 'Carta' | null; scadenza?: string | null }
export type AnnualDocuments = { customDocs: CustomAnnualDocument[]; archivedFiles: ArchivedAnnualDocument[]; legacyCustomDocs: CustomAnnualDocument[]; legacyFiles: ArchivedAnnualDocument[]; legacyUnrecognized: number }
export class AnnualDocumentInputError extends Error {}
const uuid = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i

export function documentYear(value: unknown, allowLegacy = false) {
  if (allowLegacy && value === 'legacy') return 'legacy'
  const year = typeof value === 'string' ? validWorkingYear(value) : null
  if (!year) throw new AnnualDocumentInputError('Anno scout non valido')
  return year
}
export function documentKind(value: unknown): AnnualDocumentKind {
  if (value !== 'custom' && value !== 'file') throw new AnnualDocumentInputError('Tipo di documento non valido')
  return value
}
export function documentId(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(value)) throw new AnnualDocumentInputError('Identificativo documento non valido')
  return value
}
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
function text(value: unknown, name: string, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new AnnualDocumentInputError(`${name} non valido`)
  return value.trim()
}
export function documentFileUrl(year: string, id: string, download = false) {
  return `/api/documenti-annuali?${new URLSearchParams({ year, kind: 'file', id, ...(download ? { download: '1' } : {}) })}`
}
export function groupAnnualDocuments(records: AnnualDocumentRecord[], year: string): AnnualDocuments {
  const result: AnnualDocuments = { customDocs: [], archivedFiles: [], legacyCustomDocs: [], legacyFiles: [], legacyUnrecognized: 0 }
  for (const record of records) {
    if (record.anno_scout !== year && record.anno_scout !== 'legacy') continue
    const data = object(record.dati)
    if (!data) { if (record.anno_scout === 'legacy') result.legacyUnrecognized++; continue }
    const legacy = record.anno_scout === 'legacy'
    // `quota_censimento` era una vecchia etichetta dello stesso documento: in lettura
    // viene sempre esposto con l'unica categoria canonica `ricevuta_censimento`.
    const normalizedData = record.kind === 'file' && data.tipo_documento === 'quota_censimento'
      ? { ...data, tipo_documento: 'ricevuta_censimento' }
      : data
    const item = { ...normalizedData, anno_scout: legacy ? null : record.anno_scout }
    if (record.kind === 'custom') {
      const target = legacy ? result.legacyCustomDocs : result.customDocs
      target.push({ ...item, doc_id: record.id } as CustomAnnualDocument)
    } else {
      const target = legacy ? result.legacyFiles : result.archivedFiles
      target.push({ ...item, id: record.id, file_url: documentFileUrl(record.anno_scout, record.id) } as ArchivedAnnualDocument)
    }
  }
  return result
}
export function parseAnnualDocument(input: unknown) {
  const body = object(input)
  if (!body) throw new AnnualDocumentInputError('Dati documento non validi')
  const year = documentYear(body.year)
  const kind = documentKind(body.kind)
  const item = object(body.item)
  if (!item) throw new AnnualDocumentInputError('Dati documento non validi')
  if (typeof item.ragazzo_id !== 'string' || !uuid.test(item.ragazzo_id)) throw new AnnualDocumentInputError('Ragazzo non valido')
  if (item.anno_scout && item.anno_scout !== year) throw new AnnualDocumentInputError('Il documento appartiene a un altro anno scout')
  const id = documentId(kind === 'custom' ? item.doc_id : item.id)
  if (kind === 'custom') {
    if (typeof item.consegnato !== 'boolean') throw new AnnualDocumentInputError('Stato del documento non valido')
    const isoDate = /^\d{4}-\d{2}-\d{2}$/
    const validDate = (value: string) => isoDate.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
    const scadenza = item.scadenza == null || item.scadenza === '' ? null : text(item.scadenza, 'Scadenza', 10)
    if (scadenza && !validDate(scadenza)) throw new AnnualDocumentInputError('Inserisci una data di scadenza valida')
    const validitaTipo = item.validita_tipo == null ? null : item.validita_tipo
    if (validitaTipo !== null && validitaTipo !== 'annual' && validitaTipo !== 'range' && validitaTipo !== 'forever') throw new AnnualDocumentInputError('Validità documento non valida')
    const validitaDal = item.validita_dal == null || item.validita_dal === '' ? null : text(item.validita_dal, 'Data inizio validità', 10)
    const validitaAl = item.validita_al == null || item.validita_al === '' ? null : text(item.validita_al, 'Data fine validità', 10)
    if (validitaTipo === 'range' && (!validitaDal || !validitaAl || !validDate(validitaDal) || !validDate(validitaAl) || validitaDal > validitaAl)) throw new AnnualDocumentInputError('Inserisci un intervallo di validità corretto')
    if (validitaTipo !== 'range' && (validitaDal || validitaAl)) throw new AnnualDocumentInputError('Le date sono ammesse solo per la validità dal/al')
    return { year, kind, id, boyId: item.ragazzo_id, fileUrl: null, data: { ragazzo_id: item.ragazzo_id, doc_id: id, titolo: text(item.titolo, 'Titolo'), consegnato: item.consegnato, ...(scadenza ? { scadenza } : {}), ...(validitaTipo ? { validita_tipo: validitaTipo, validita_dal: validitaDal, validita_al: validitaAl } : {}), anno_scout: year } }
  }
  if (typeof item.file_url !== 'string') throw new AnnualDocumentInputError('File non valido')
  const match = item.file_url.match(/^data:(application\/pdf|image\/(?:png|jpeg|webp|gif|heic|heif));base64,([A-Za-z0-9+/]+={0,2})$/)
  if (!match || match[2].length % 4 !== 0) throw new AnnualDocumentInputError('Carica un PDF o una foto PNG, JPEG, WebP, GIF o HEIC')
  if (match[2].length > 4 * 1024 * 1024) throw new AnnualDocumentInputError('Il documento supera 3 MB. Riduci la dimensione del file prima del caricamento')
  const createdAt = typeof item.created_at === 'string' && !Number.isNaN(Date.parse(item.created_at)) ? item.created_at : new Date().toISOString()
  const tipoDocumento = text(item.tipo_documento, 'Categoria')
  const eventoId = item.evento_id == null ? null : text(item.evento_id, 'Evento', 36)
  if (eventoId && !uuid.test(eventoId)) throw new AnnualDocumentInputError('Evento non valido')
  const tipoEvento = item.tipo_evento == null ? null : item.tipo_evento
  if (tipoEvento !== null && tipoEvento !== 'CI' && tipoEvento !== 'CE') throw new AnnualDocumentInputError('Tipo campo non valido')
  if ((tipoDocumento === 'ricevuta_pagamento_ci' || tipoDocumento === 'ricevuta_pagamento_ce') && (!eventoId || tipoEvento !== (tipoDocumento.endsWith('_ci') ? 'CI' : 'CE'))) throw new AnnualDocumentInputError('Seleziona l’evento corretto per la ricevuta del campo')
  const validitaTipo = item.validita_tipo === null ? null : item.validita_tipo == null ? 'annual' : item.validita_tipo
  if (validitaTipo !== null && validitaTipo !== 'annual' && validitaTipo !== 'range' && validitaTipo !== 'forever') throw new AnnualDocumentInputError('Validità documento non valida')
  const validitaDal = item.validita_dal == null || item.validita_dal === '' ? null : text(item.validita_dal, 'Data inizio validità', 10)
  const validitaAl = item.validita_al == null || item.validita_al === '' ? null : text(item.validita_al, 'Data fine validità', 10)
  const isoDate = /^\d{4}-\d{2}-\d{2}$/
  const validDate = (value: string) => isoDate.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  if (validitaTipo === 'range' && (!validitaDal || !validitaAl || !validDate(validitaDal) || !validDate(validitaAl) || validitaDal > validitaAl)) throw new AnnualDocumentInputError('Inserisci un intervallo di validità corretto')
  if (validitaTipo !== 'range' && (validitaDal || validitaAl)) throw new AnnualDocumentInputError('Le date sono ammesse solo per la validità dal/al')
  const importo = item.importo_pagato == null ? null : Number(item.importo_pagato)
  if (importo !== null && (!Number.isFinite(importo) || importo < 0 || importo > 100000)) throw new AnnualDocumentInputError('Importo ricevuta non valido')
  const titoloDocumento = text(item.titolo_documento, 'Titolo')
  const isTesseraSanitaria = /tessera[ _-]*sanitaria/i.test(`${tipoDocumento} ${titoloDocumento}`)
  const scadenza = item.scadenza == null || item.scadenza === '' ? null : text(item.scadenza, 'Scadenza tessera sanitaria', 10)
  if (scadenza !== null && !validDate(scadenza)) throw new AnnualDocumentInputError('Inserisci una data di scadenza valida')
  if (isTesseraSanitaria && !scadenza) throw new AnnualDocumentInputError('Inserisci la scadenza della tessera sanitaria')
  const metodo = item.metodo_pagamento == null ? null : item.metodo_pagamento
  if (metodo !== null && metodo !== 'Contanti' && metodo !== 'Bonifico' && metodo !== 'Carta') throw new AnnualDocumentInputError('Metodo di pagamento non valido')
  return { year, kind, id, boyId: item.ragazzo_id, fileUrl: item.file_url, data: { id, ragazzo_id: item.ragazzo_id, ragazzo_nome: text(item.ragazzo_nome, 'Nome ragazzo'), titolo_documento: titoloDocumento, tipo_documento: tipoDocumento, file_name: text(item.file_name, 'Nome file'), mime_type: match[1], created_at: createdAt, anno_scout: year, validita_tipo: validitaTipo, validita_dal: validitaDal, validita_al: validitaAl, ...(eventoId ? { evento_id: eventoId } : {}), ...(tipoEvento ? { tipo_evento: tipoEvento } : {}), ...(importo !== null ? { importo_pagato: importo } : {}), ...(metodo ? { metodo_pagamento: metodo } : {}), ...(scadenza ? { scadenza } : {}) } }
}
