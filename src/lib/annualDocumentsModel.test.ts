import { expect, it } from 'vitest'
import { documentYear, groupAnnualDocuments, parseAnnualDocument, type AnnualDocumentRecord } from './annualDocumentsModel'

const boyId = '00000000-0000-4000-8000-000000000001'
const custom = { doc_id: 'doc-one', ragazzo_id: boyId, titolo: 'Privacy', consegnato: true }
const file = { id: 'file-one', ragazzo_id: boyId, ragazzo_nome: 'Nome Cognome', titolo_documento: 'Privacy', tipo_documento: 'foglio_privacy_firmato', file_name: 'privacy.pdf', file_url: 'data:application/pdf;base64,JVBERi0=', mime_type: 'application/pdf', created_at: '2026-01-01T00:00:00Z' }

it('separa i documenti dei due anni e conserva i legacy senza conteggiarli come consegnati nell’anno corrente', () => {
  const records: AnnualDocumentRecord[] = [
    { anno_scout: '2025-2026', kind: 'custom', id: custom.doc_id, dati: custom },
    { anno_scout: '2026-2027', kind: 'custom', id: custom.doc_id, dati: { ...custom, consegnato: false } },
    { anno_scout: 'legacy', kind: 'custom', id: 'old-custom', dati: custom },
    { anno_scout: 'legacy', kind: 'file', id: 'old-file', dati: { ...file, file_url: undefined, created_at: '2026-01-01T00:00:00Z' } },
    { anno_scout: '2025-2026', kind: 'file', id: file.id, dati: file },
  ]
  const original = JSON.stringify(records)
  const current = groupAnnualDocuments(records, '2026-2027')
  expect(current.customDocs).toMatchObject([{ consegnato: false, anno_scout: '2026-2027' }])
  expect(current.archivedFiles).toEqual([])
  expect(current.legacyCustomDocs).toMatchObject([{ consegnato: true, anno_scout: null }])
  expect(current.legacyFiles).toMatchObject([{ id: 'old-file', anno_scout: null, file_url: '/api/documenti-annuali?year=legacy&kind=file&id=old-file' }])
  expect(groupAnnualDocuments(records, '2025-2026').customDocs[0].consegnato).toBe(true)
  expect(JSON.stringify(records)).toBe(original)
})
it('richiede anno esplicito valido e non attribuisce automaticamente i documenti legacy a un anno', () => {
  expect(() => parseAnnualDocument({ year: 'legacy', kind: 'custom', item: custom })).toThrow('Anno scout')
  expect(() => parseAnnualDocument({ kind: 'custom', item: custom })).toThrow('Anno scout')
  expect(() => documentYear('2025-2027')).toThrow('Anno scout')
  expect(() => parseAnnualDocument({ year: '2026-2027', kind: 'custom', item: { ...custom, anno_scout: '2025-2026' } })).toThrow('altro anno')
})
it('salva un singolo record con ragazzo, anno e stato, senza accettare un intero archivio', () => {
  expect(parseAnnualDocument({ year: '2025-2026', kind: 'custom', item: custom })).toMatchObject({ year: '2025-2026', id: 'doc-one', fileUrl: null, data: { ...custom, anno_scout: '2025-2026' } })
  expect(() => parseAnnualDocument({ year: '2025-2026', kind: 'custom', item: [custom] })).toThrow('Dati documento')
  expect(() => parseAnnualDocument({ year: '2025-2026', kind: 'custom', item: { ...custom, consegnato: 'true' } })).toThrow('Stato')
})
it('separa i byte dal JSON di elenco e rifiuta contenuti attivi o richieste troppo grandi', () => {
  const parsed = parseAnnualDocument({ year: '2025-2026', kind: 'file', item: file })
  expect(parsed.fileUrl).toBe(file.file_url)
  expect(parsed.data).not.toHaveProperty('file_url')
  expect(() => parseAnnualDocument({ year: '2025-2026', kind: 'file', item: { ...file, file_url: 'data:text/html;base64,AAAA' } })).toThrow('PDF')
  expect(() => parseAnnualDocument({ year: '2025-2026', kind: 'file', item: { ...file, file_url: `data:application/pdf;base64,${'A'.repeat(4 * 1024 * 1024 + 4)}` } })).toThrow('3 MB')
})


it('preserves event, amount and payment method on CI and CE receipt records', () => {
  const eventId = '22222222-2222-4222-8222-222222222222'
  const parsed = parseAnnualDocument({
    year: '2026-2027',
    kind: 'file',
    item: {
      ...file,
      id: `camp-${eventId}-${boyId}`,
      tipo_documento: 'ricevuta_pagamento_ci',
      evento_id: eventId,
      tipo_evento: 'CI',
      importo_pagato: 125,
      metodo_pagamento: 'Bonifico',
    },
  })
  expect(parsed.data).toMatchObject({ evento_id: eventId, tipo_evento: 'CI', importo_pagato: 125, metodo_pagamento: 'Bonifico' })
})

it('rejects a camp receipt associated with the wrong event type', () => {
  const eventId = '22222222-2222-4222-8222-222222222222'
  expect(() => parseAnnualDocument({
    year: '2026-2027',
    kind: 'file',
    item: { ...file, id: `camp-${eventId}-${boyId}`, tipo_documento: 'ricevuta_pagamento_ci', evento_id: eventId, tipo_evento: 'CE' },
  })).toThrow('evento corretto')
})

it('accepts card as a census receipt payment method', () => {
  const parsed = parseAnnualDocument({
    year: '2026-2027',
    kind: 'file',
    item: { ...file, id: `census-${boyId}`, tipo_documento: 'ricevuta_censimento', importo_pagato: 45, metodo_pagamento: 'Carta' },
  })
  expect(parsed.data).toMatchObject({ importo_pagato: 45, metodo_pagamento: 'Carta' })
})


it('normalizes the former quota_censimento label to the single ricevuta_censimento category', () => {
  const oldReceipt = {
    ...file,
    id: '60b8e529-da3d-4e88-93a0-18742dd0f4be',
    tipo_documento: 'quota_censimento',
    titolo_documento: 'Quota Censimento',
    importo_pagato: undefined,
    metodo_pagamento: undefined,
  }
  const records: AnnualDocumentRecord[] = [
    { anno_scout: '2026-2027', kind: 'file', id: oldReceipt.id, dati: oldReceipt },
  ]
  const grouped = groupAnnualDocuments(records, '2026-2027')
  expect(grouped.archivedFiles).toHaveLength(1)
  expect(grouped.archivedFiles[0]).toMatchObject({
    id: oldReceipt.id,
    ragazzo_id: boyId,
    tipo_documento: 'ricevuta_censimento',
  })
  expect(grouped.archivedFiles[0]).not.toHaveProperty('importo_pagato')
  expect(grouped.archivedFiles[0]).not.toHaveProperty('metodo_pagamento')
  expect(records[0].dati).toMatchObject({ tipo_documento: 'quota_censimento' })
  expect(groupAnnualDocuments(records, '2026-2027').archivedFiles[0].tipo_documento).toBe('ricevuta_censimento')
})

it('stores annual, permanent and date-range validity on archived documents', () => {
  const annual = parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...file, validita_tipo: 'annual' } })
  expect(annual.data).toMatchObject({ validita_tipo: 'annual', validita_dal: null, validita_al: null })
  const forever = parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...file, validita_tipo: 'forever' } })
  expect(forever.data).toMatchObject({ validita_tipo: 'forever', validita_dal: null, validita_al: null })
  const range = parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...file, validita_tipo: 'range', validita_dal: '2026-01-01', validita_al: '2027-01-01' } })
  expect(range.data).toMatchObject({ validita_tipo: 'range', validita_dal: '2026-01-01', validita_al: '2027-01-01' })
})
it('rejects invalid or incomplete date-range validity', () => {
  expect(() => parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...file, validita_tipo: 'range', validita_dal: '2026-01-02', validita_al: '2026-01-01' } })).toThrow('intervallo')
  expect(() => parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...file, validita_tipo: 'range', validita_dal: '2026-01-01' } })).toThrow('intervallo')
})


it('requires and stores an explicit expiry date for health card documents', () => {
  const tessera = { ...file, id: 'health-card-one', tipo_documento: 'tessera_sanitaria', titolo_documento: 'Tessera Sanitaria' }
  expect(() => parseAnnualDocument({ year: '2026-2027', kind: 'file', item: tessera })).toThrow('scadenza della tessera sanitaria')
  const parsed = parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...tessera, scadenza: '2028-04-30' } })
  expect(parsed.data).toMatchObject({ tipo_documento: 'tessera_sanitaria', scadenza: '2028-04-30' })
  expect(() => parseAnnualDocument({ year: '2026-2027', kind: 'file', item: { ...tessera, scadenza: '2028-02-31' } })).toThrow('data di scadenza valida')
})
