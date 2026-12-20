'use client'

import { annualBoyUpdate } from '@/lib/annualRoster/client'
import { useState, useEffect } from 'react'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { 
  FolderArchive, 
  FileText, 
  Search, 
  Download, 
  Eye, 
  Trash2, 
  Upload, 
  Loader2, 
  CheckCircle2, 
  ShieldCheck, 
  HeartPulse, 
  FileCheck,
  File,
  Plus,
  User,
  Users,
  Paperclip
} from 'lucide-react'
import { toast } from 'sonner'
import { loadAnnualDocuments, saveAnnualDocument, deleteAnnualDocument } from '@/lib/annualDocuments'
import { documentFileUrl } from '@/lib/annualDocumentsModel'
import { LegacyDocuments } from '@/components/documents/LegacyDocuments'
import { Database } from '@/types/database.types'

type Ragazzo = Database['public']['Tables']['ragazzi']['Row']
type Evento = Database['public']['Tables']['eventi']['Row']
type PrivacyField = 'foglio_privacy_firmato' | 'partecipazione_ci' | 'scheda_medica_ci' | 'partecipazione_ce' | 'scheda_medica_ce' | 'quota_censimento' | 'ricevuta_censimento'

interface ArchivedDocumentFile {
  id: string
  ragazzo_id: string
  ragazzo_nome: string
  titolo_documento: string
  tipo_documento: string
  file_name: string
  file_url: string
  mime_type: string
  created_at: string
  validita_tipo?: 'annual' | 'range' | 'forever' | null
  validita_dal?: string | null
  validita_al?: string | null
  evento_id?: string | null
  tipo_evento?: 'CI' | 'CE' | null
  importo_pagato?: number | null
  metodo_pagamento?: 'Contanti' | 'Bonifico' | 'Carta' | null
  scadenza?: string | null
}

export function ArchivioDocumentiClient({ initialRagazzi, currentYear, initialEventi = [] }: { initialRagazzi: Ragazzo[]; currentYear: string; initialEventi?: Evento[] }) {
  const [ragazzi, setRagazzi] = useState<Ragazzo[]>(initialRagazzi)
  const [archivedFiles, setArchivedFiles] = useState<ArchivedDocumentFile[]>([])
  const [legacyFiles, setLegacyFiles] = useState<ArchivedDocumentFile[]>([])
  const [legacyCustomDocs, setLegacyCustomDocs] = useState<Awaited<ReturnType<typeof loadAnnualDocuments>>['legacyCustomDocs']>([])
  const [documentsError, setDocumentsError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedPattuglia, setSelectedPattuglia] = useState<string>('TUTTE')
  
  // Modale per Anteprima / Visualizzazione veloce file
  const [previewFile, setPreviewFile] = useState<ArchivedDocumentFile | null>(null)

  // Modale Caricamento File per Persona
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [targetScoutForUpload, setTargetScoutForUpload] = useState<Ragazzo | null>(null)
  const [selectedFileObj, setSelectedFileObj] = useState<File | null>(null)
  const [uploadTitolo, setUploadTitolo] = useState('')
  const [uploadTipoDoc, setUploadTipoDoc] = useState('foglio_privacy_firmato')
  const [isUploading, setIsUploading] = useState(false)
  const [uploadEventoId, setUploadEventoId] = useState('')
  const [uploadImporto, setUploadImporto] = useState('')
  const [uploadMetodo, setUploadMetodo] = useState<'Contanti' | 'Bonifico' | 'Carta'>('Bonifico')
  const [validitaTipo, setValiditaTipo] = useState<'annual' | 'range' | 'forever'>('annual')
  const [validitaDal, setValiditaDal] = useState('')
  const [validitaAl, setValiditaAl] = useState('')
  const [tesseraScadenza, setTesseraScadenza] = useState('')
  const isTesseraSanitaria = /tessera[ _-]*sanitaria/i.test(`${uploadTipoDoc} ${uploadTitolo}`)
  const isCensusReceipt = uploadTipoDoc === 'ricevuta_censimento'
  const isEventReceipt = uploadTipoDoc === 'ricevuta_pagamento_ci' || uploadTipoDoc === 'ricevuta_pagamento_ce'
  const selectedEvent = initialEventi.find(event => event.id === uploadEventoId)
  const eventTypeForReceipt = uploadTipoDoc === 'ricevuta_pagamento_ci' ? 'CI' : uploadTipoDoc === 'ricevuta_pagamento_ce' ? 'CE' : null

  useEffect(() => { setRagazzi(initialRagazzi) }, [initialRagazzi])
  useEffect(() => {
    let active = true
    setArchivedFiles([]); setLegacyFiles([]); setLegacyCustomDocs([]); setDocumentsError(null); setPreviewFile(null)
    setIsUploadOpen(false); setTargetScoutForUpload(null); setSelectedFileObj(null)
    loadAnnualDocuments(currentYear).then(data => {
      if (active) { setArchivedFiles(data.archivedFiles); setLegacyFiles(data.legacyFiles); setLegacyCustomDocs(data.legacyCustomDocs) }
    }).catch(() => { if (active) setDocumentsError('Impossibile caricare i documenti. Ricarica la pagina prima di modificarli.') })
    return () => { active = false }
  }, [currentYear])

  const saveArchivedFileToDb = async (item: ArchivedDocumentFile) => {
    await saveAnnualDocument(currentYear, 'file', item)
    setArchivedFiles(previous => [{ ...item, file_url: documentFileUrl(currentYear, item.id) }, ...previous.filter(file => file.id !== item.id)])
  }

  const expiryLabel = (file: ArchivedDocumentFile) => !file.scadenza ? null : new Date(`${file.scadenza}T00:00:00`).getTime() < new Date(new Date().toDateString()).getTime() ? 'Tessera sanitaria scaduta' : 'Tessera sanitaria valida'
  const validityLabel = (file: ArchivedDocumentFile) => file.validita_tipo === 'forever' ? 'Validità: per sempre' : file.validita_tipo === 'range' && file.validita_dal && file.validita_al ? `Validità: dal ${new Date(file.validita_dal).toLocaleDateString('it-IT')} al ${new Date(file.validita_al).toLocaleDateString('it-IT')}`  : file.validita_tipo === 'annual' ? 'Validità: anno scout' : ''

  const cleanFileNameToTitle = (fileName: string) => {
    return fileName
      .replace(/\.[^/.]+$/, "")
      .replace(/[_-]/g, " ")
      .trim()
  }

  const handleFileSelection = (file: File) => {
    setSelectedFileObj(file)
    if (!uploadImporto.trim() && targetScoutForUpload) setUploadImporto('')
    if (!uploadTitolo.trim()) {
      setUploadTitolo(cleanFileNameToTitle(file.name))
    }
  }

  const handleUploadFile = async () => {
    if (!targetScoutForUpload || !selectedFileObj) {
      toast.error('Seleziona sia il ragazzo che il file da archiviare')
      return
    }

    setIsUploading(true)
    try {
      const file = selectedFileObj
      if (file.size === 0 || file.size > 3 * 1024 * 1024) {
        toast.error('Il documento deve avere una dimensione massima di 3 MB')
        return
      }
      const base64Url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Formato file non leggibile'))
        reader.onerror = () => reject(reader.error || new Error('Errore lettura file'))
        reader.readAsDataURL(file)
      })
      const finalTitle = uploadTitolo.trim() || cleanFileNameToTitle(file.name)
      const requiresHealthCardExpiry = /tessera[ _-]*sanitaria/i.test(`${uploadTipoDoc} ${finalTitle}`)
      if (requiresHealthCardExpiry && !tesseraScadenza) throw new Error('Inserisci la data di scadenza della tessera sanitaria')

      const amount = uploadImporto.trim() === '' ? null : Number(uploadImporto)
      if ((isCensusReceipt || isEventReceipt) && (amount === null || !Number.isFinite(amount) || amount < 0)) throw new Error('Inserisci l’importo effettivamente pagato')
      if (isEventReceipt && (!selectedEvent || selectedEvent.tipo_evento?.toUpperCase() !== eventTypeForReceipt)) throw new Error('Seleziona un evento del tipo di campo corretto')
      const newArchivedItem: ArchivedDocumentFile = {
          id: isCensusReceipt ? `census-${targetScoutForUpload.id}` : isEventReceipt && selectedEvent ? `camp-${selectedEvent.id}-${targetScoutForUpload.id}` : crypto.randomUUID(), ragazzo_id: targetScoutForUpload.id,
          ragazzo_nome: `${targetScoutForUpload.nome} ${targetScoutForUpload.cognome}`,
          titolo_documento: finalTitle, tipo_documento: uploadTipoDoc,
          file_name: file.name, file_url: base64Url, mime_type: file.type,
          created_at: new Date().toISOString(),
          validita_tipo: isTesseraSanitaria ? null : validitaTipo,
          validita_dal: !isTesseraSanitaria && validitaTipo === 'range' ? validitaDal : null,
          validita_al: !isTesseraSanitaria && validitaTipo === 'range' ? validitaAl : null,
          ...(requiresHealthCardExpiry ? { scadenza: tesseraScadenza } : {}),
          ...(isEventReceipt && selectedEvent ? { evento_id: selectedEvent.id, tipo_evento: eventTypeForReceipt!, importo_pagato: amount, metodo_pagamento: uploadMetodo } : {}),
          ...(isCensusReceipt ? { importo_pagato: amount, metodo_pagamento: uploadMetodo } : {})
      }

      await saveArchivedFileToDb(newArchivedItem)
      try {
        if (isCensusReceipt) {
          const { error } = await annualBoyUpdate(targetScoutForUpload.id, { quota_censimento: true, ricevuta_censimento: true, importo_censimento: amount }, currentYear, { method: uploadMetodo })
          if (error) throw new Error(error.message)
          setRagazzi(previous => previous.map(person => person.id === targetScoutForUpload.id ? { ...person, quota_censimento: true, ricevuta_censimento: true, importo_censimento: amount } : person))
        } else if (isEventReceipt && selectedEvent) {
          const response = await fetch('/api/uscite/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ragazziIds: [targetScoutForUpload.id], eventoId: selectedEvent.id, riscosso: true, metodoPagamento: uploadMetodo, quotaDovuta: amount, aggiornaMetodoEvento: false }) })
          const result = await response.json()
          if (!response.ok || !result.success) throw new Error(result.error || 'Pagamento del campo non aggiornato in Cassa')
        } else if (uploadTipoDoc in targetScoutForUpload) {
          const field = uploadTipoDoc as PrivacyField
          const { error } = await annualBoyUpdate(targetScoutForUpload.id, { [field]: true }, currentYear)
          if (error) throw new Error(error.message)
          setRagazzi(previous => previous.map(person => person.id === targetScoutForUpload.id ? { ...person, [field]: true } : person))
        }
      } catch (syncError) {
        await deleteAnnualDocument(currentYear, 'file', newArchivedItem.id)
        setArchivedFiles(previous => previous.filter(item => item.id !== newArchivedItem.id))
        throw syncError
      }

      toast.success(`Documento salvato e pagamento sincronizzato per ${targetScoutForUpload.nome}!`)
      setIsUploadOpen(false)
      setSelectedFileObj(null)
      setUploadTitolo('')
      setUploadImporto('')
      setUploadEventoId('')
      setValiditaTipo('annual'); setValiditaDal(''); setValiditaAl('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossibile salvare il documento')
    } finally {
      setIsUploading(false)
    }
  }

  const handleDeleteFile = async (fileId: string) => {
    if (!confirm('Eliminare definitivamente questo file dall’archivio? La consegna cartacea resterà invariata.')) return
    try {
      const archived = archivedFiles.find(file => file.id === fileId)
      await deleteAnnualDocument(currentYear, 'file', fileId)
      setArchivedFiles(previous => previous.filter(file => file.id !== fileId))
      if (archived?.tipo_documento === 'ricevuta_censimento') {
        const { error } = await annualBoyUpdate(archived.ragazzo_id, { ricevuta_censimento: false }, currentYear)
        if (error) toast.warning('File eliminato, ma la flag censimento non è stata aggiornata')
        else setRagazzi(previous => previous.map(person => person.id === archived.ragazzo_id ? { ...person, ricevuta_censimento: false } : person))
      }
      toast.success('Documento eliminato dall’archivio')
      if (previewFile?.id === fileId) setPreviewFile(null)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Documento non eliminato. Riprova.') }
  }

  const handleDeleteLegacyFile = async (fileId: string) => {
    if (!confirm('Eliminare definitivamente questo documento precedente senza anno?')) return
    try {
      await deleteAnnualDocument('legacy', 'file', fileId)
      setLegacyFiles(previous => previous.filter(file => file.id !== fileId))
      toast.success('Documento precedente eliminato')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Documento precedente non eliminato') }
  }

  const handleDeleteLegacyCustomDoc = async (docId: string) => {
    if (!confirm('Eliminare definitivamente questa registrazione precedente senza anno?')) return
    try {
      await deleteAnnualDocument('legacy', 'custom', docId)
      setLegacyCustomDocs(previous => previous.filter(doc => doc.doc_id !== docId))
      toast.success('Registrazione precedente eliminata')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Registrazione precedente non eliminata') }
  }

  const pattuglie = Array.from(new Set(ragazzi.map(r => r.pattuglia).filter(Boolean))) as string[]

  // Filtra ragazzi in base alla ricerca ed alla squadriglia
  const filteredRagazzi = ragazzi.filter(r => {
    const name = `${r.nome || ''} ${r.cognome || ''} ${r.pattuglia || ''}`.toLowerCase()
    const matchesSearch = name.includes(searchTerm.toLowerCase())
    const matchesPattuglia = selectedPattuglia === 'TUTTE' || r.pattuglia === selectedPattuglia
    return matchesSearch && matchesPattuglia
  })

  return (
    <div className="p-4 md:space-y-5 max-w-7xl mx-auto">
      {documentsError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm">{documentsError}</p>}
      <LegacyDocuments files={legacyFiles} customDocs={legacyCustomDocs} year={currentYear} onDeleteFile={handleDeleteLegacyFile} onDeleteCustomDoc={handleDeleteLegacyCustomDoc} />
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FolderArchive className="w-8 h-8 text-purple-700" />
            Archivio Documenti Diviso per Esploratore
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Anno scout {currentYear.replace('-', '/')} · ogni persona ha la sua scheda con i documenti di questo anno.
          </p>
        </div>
      </div>

      {/* Barra Filtri ed Ricerca Persone */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
        <div className="flex flex-wrap gap-2 flex-1">
          {/* Filtro Squadriglia */}
          <div className="w-full sm:w-56">
            <Select value={selectedPattuglia} onValueChange={(value) => setSelectedPattuglia(value ?? 'TUTTE')}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Tutte le Squadriglie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TUTTE">TUTTE LE SQUADRIGLIE</SelectItem>
                {pattuglie.map(p => (
                  <SelectItem key={p} value={p}>{p}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Ricerca Testuale Ragazzo */}
        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input 
            placeholder="Cerca esploratore per nome..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9 h-9 text-xs bg-white"
          />
        </div>
      </div>

      {/* SCHEDE ESPLORATORI - DIVISO PER PERSONA */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredRagazzi.map(r => {
          const personFiles = archivedFiles.filter(f => f.ragazzo_id === r.id)

          return (
            <Card key={r.id} className="border-slate-200/90 shadow-2xs hover:shadow-md transition-all rounded-xl bg-white flex flex-col justify-between overflow-hidden">
              <CardHeader className="p-4 bg-slate-50/80 border-b border-slate-100 pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
                      {r.nome[0]}{r.cognome[0]}
                    </div>
                    <div>
                      <CardTitle className="text-base font-bold text-slate-900">
                        {r.nome} {r.cognome}
                      </CardTitle>
                      <div className="text-xs text-slate-500 font-normal">
                        {r.pattuglia || 'Nessuna Squadriglia'}
                      </div>
                    </div>
                  </div>

                  <Badge variant="outline" className="bg-purple-50 text-purple-800 border-purple-200 text-xs font-semibold">
                    {personFiles.length} {personFiles.length === 1 ? 'file' : 'file'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="p-4 space-y-3 flex-1">
                {personFiles.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                    Nessun documento salvato in archivio per {r.nome}.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Documenti In Archivio:</div>
                    <div className="space-y-1.5">
                      {personFiles.map(file => (
                        <div 
                          key={file.id} 
                          className="flex items-center justify-between bg-purple-50/60 border border-purple-100 hover:border-purple-300 rounded-lg p-2.5 transition-colors cursor-pointer"
                          onClick={() => setPreviewFile(file)}
                        >
                          <div className="flex items-center gap-2 overflow-hidden pr-2">
                            <File className="w-4 h-4 text-purple-600 shrink-0" />
                            <div className="truncate">
                              <div className="font-semibold text-xs text-purple-950 truncate">{file.titolo_documento}</div>
                              <div className="text-[10px] text-purple-600">{file.file_name}</div><div className="text-[10px] text-slate-500">{validityLabel(file)}</div>{expiryLabel(file) && <div className={`text-[10px] font-semibold ${expiryLabel(file) === "Tessera sanitaria scaduta" ? "text-rose-600" : "text-emerald-700"}`}>{expiryLabel(file)} • {new Date(file.scadenza! + "T00:00:00").toLocaleDateString("it-IT")}</div>}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Button 
                              size="icon" 
                              variant="ghost" 
                              className="h-7 w-7 text-purple-700 hover:bg-purple-100"
                              onClick={(e) => { e.stopPropagation(); setPreviewFile(file); }}
                              title="Visualizza Documento"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            <Button 
                              size="icon" 
                              variant="ghost" 
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50"
                              onClick={(e) => { e.stopPropagation(); handleDeleteFile(file.id); }}
                              title="Elimina"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>

              <CardFooter className="p-3 bg-slate-50/60 border-t border-slate-100">
                <Button 
                  onClick={() => { setTargetScoutForUpload(r); setUploadImporto(''); setUploadEventoId(''); setUploadMetodo('Bonifico'); setIsUploadOpen(true); }}
                  variant="outline" 
                  size="sm"
                  className="w-full border-purple-200 text-purple-800 hover:bg-purple-50 text-xs font-semibold gap-1.5 rounded-xl"
                >
                  <Upload className="w-3.5 h-3.5" /> Aggiungi Documento a {r.nome}
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {/* MODALE VISUALIZZATORE VELOCE ANTEPRIMA DOCUMENTO */}
      <Dialog open={!!previewFile} onOpenChange={(open) => !open && setPreviewFile(null)}>
        <DialogContent className="sm:max-w-[800px] h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 bg-purple-900 text-white flex flex-row items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold flex items-center gap-2 text-white">
                <Eye className="w-5 h-5 text-amber-400" />
                {previewFile?.titolo_documento}
              </DialogTitle>
              <DialogDescription className="text-xs text-purple-200 mt-0.5">
                Associato a: {previewFile?.ragazzo_nome} • {previewFile?.file_name}
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="flex-1 bg-slate-100 p-2 overflow-hidden">
            {previewFile && (
              <iframe 
                src={previewFile.file_url} 
                className="w-full h-full rounded-lg border-0 bg-white" 
                title="Anteprima Documento"
              />
            )}
          </div>

          <DialogFooter className="p-3 bg-white border-t flex justify-between items-center">
            <Button variant="outline" size="sm" onClick={() => setPreviewFile(null)}>Chiudi Anteprima</Button>
            {previewFile && (
              <Button 
                size="sm" 
                onClick={() => {
                  const link = document.createElement('a')
                  link.href = previewFile.file_url
                  link.download = previewFile.file_name
                  link.click()
                }}
                className="bg-purple-700 hover:bg-purple-800 text-white font-medium text-xs gap-1.5"
              >
                <Download className="w-4 h-4" /> Scarica File Originale
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE CARICAMENTO DOCUMENTO DEDICATO ALLA PERSONA */}
      <Dialog open={isUploadOpen} onOpenChange={open => { setIsUploadOpen(open); if (!open) { setValiditaTipo('annual'); setValiditaDal(''); setValiditaAl(''); setTesseraScadenza('') } }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-purple-900 flex items-center gap-2">
              <Upload className="w-5 h-5" /> Aggiungi Documento a {targetScoutForUpload?.nome} {targetScoutForUpload?.cognome}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Carica un file PDF o Foto: la casella corrispondente risulterà spuntata in automatico.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1">
              <Label>Tipo Documento</Label>
              <Select value={uploadTipoDoc} onValueChange={(value) => { const next = value ?? 'foglio_privacy_firmato'; setUploadTipoDoc(next); if (next === 'ricevuta_pagamento_ci' || next === 'ricevuta_pagamento_ce') setUploadMetodo('Bonifico') }}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Tipo Documento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="foglio_privacy_firmato">Modulo Privacy AGESCI</SelectItem>
                  <SelectItem value="scheda_medica_ci">Scheda Medica Campo Invernale</SelectItem>
                  <SelectItem value="scheda_medica_ce">Scheda Medica Campo Estivo</SelectItem>
                  <SelectItem value="ricevuta_censimento">Ricevuta Censimento</SelectItem>
                  <SelectItem value="ricevuta_pagamento_ci">Ricevuta Pagamento Campo Invernale</SelectItem>
                  <SelectItem value="ricevuta_pagamento_ce">Ricevuta Pagamento Campo Estivo</SelectItem>
                  <SelectItem value="Certificato Medico">Certificato Medico / Agonistico</SelectItem>
                  <SelectItem value="tessera_sanitaria">Tessera Sanitaria</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {!isTesseraSanitaria && <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
              <Label className="font-semibold text-indigo-950">Periodo di validità</Label>
              <Select value={validitaTipo} onValueChange={value => setValiditaTipo((value || 'annual') as 'annual' | 'range' | 'forever')}>
                <SelectTrigger className="h-9 bg-white text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="annual">Per l’anno scout</SelectItem><SelectItem value="range">Da una data a un’altra</SelectItem><SelectItem value="forever">Senza scadenza (per sempre)</SelectItem></SelectContent>
              </Select>
              {validitaTipo === 'range' && <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Valido dal</Label><Input type="date" value={validitaDal} onChange={event => setValiditaDal(event.target.value)} /></div><div className="space-y-1"><Label>Valido fino al</Label><Input type="date" value={validitaAl} onChange={event => setValiditaAl(event.target.value)} /></div></div>}
            </div>}
            {isTesseraSanitaria && <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3"><Label className="font-semibold text-amber-950">Scadenza tessera sanitaria</Label><Input type="date" value={tesseraScadenza} onChange={event => setTesseraScadenza(event.target.value)} className="h-9 bg-white" required /><p className="text-[11px] text-amber-800">La scadenza verrà evidenziata nell’archivio quando la tessera sarà scaduta.</p></div>}

            {(isCensusReceipt || isEventReceipt) && <div className="grid grid-cols-2 gap-3">
              {isEventReceipt && <div className="col-span-2 space-y-1"><Label>Evento</Label><Select value={uploadEventoId} onValueChange={value => setUploadEventoId(value || '')}><SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Seleziona il campo" /></SelectTrigger><SelectContent>{initialEventi.filter(event => event.tipo_evento?.toUpperCase() === eventTypeForReceipt).map(event => <SelectItem key={event.id} value={event.id}>{event.nome_evento}</SelectItem>)}</SelectContent></Select></div>}
              <div className="space-y-1"><Label>Quota pagata (€)</Label><Input type="number" min="0" step="0.01" value={uploadImporto} onChange={event => setUploadImporto(event.target.value)} className="h-9" placeholder="Importo effettivo" /></div>
              <div className="space-y-1"><Label>Metodo pagamento</Label><Select value={uploadMetodo} onValueChange={value => setUploadMetodo((value || 'Bonifico') as 'Contanti' | 'Bonifico' | 'Carta')}><SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Contanti">Contanti</SelectItem><SelectItem value="Bonifico">Bonifico</SelectItem>{isCensusReceipt && <SelectItem value="Carta">Carta</SelectItem>}</SelectContent></Select></div>
              <p className="col-span-2 text-[11px] text-muted-foreground">Il pagamento verrà registrato una sola volta nella Cassa Reparto e collegato al ragazzo{isEventReceipt ? ' e all’evento selezionato' : ''}.</p>
            </div>}

            <div className="border-2 border-dashed border-purple-200 rounded-xl p-6 text-center hover:border-purple-500 transition-colors bg-purple-50/50">
              {selectedFileObj ? (
                <div className="bg-purple-100/80 p-3 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2 text-left overflow-hidden">
                    <File className="w-5 h-5 text-purple-700 shrink-0" />
                    <div>
                      <div className="font-bold text-purple-900 truncate">{selectedFileObj.name}</div>
                      <div className="text-[10px] text-purple-700 font-medium">Nome Auto-Impostato</div>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedFileObj(null)} className="h-7 text-xs text-rose-600">Cambia</Button>
                </div>
              ) : (
                <label className="cursor-pointer flex flex-col items-center justify-center space-y-2">
                  <Upload className="w-8 h-8 text-purple-600" />
                  <span className="text-xs font-semibold text-purple-900">Seleziona File PDF o Foto</span>
                  <input 
                    type="file" 
                    accept="image/*,application/pdf" 
                    className="hidden" 
                    onChange={e => {
                      if (e.target.files?.[0]) handleFileSelection(e.target.files[0])
                    }} 
                  />
                </label>
              )}
            </div>

            {selectedFileObj && (
              <div className="space-y-1">
                <Label>Titolo Assegnato al Documento</Label>
                <Input 
                  value={uploadTitolo}
                  onChange={e => setUploadTitolo(e.target.value)}
                  placeholder="Nome Titolo"
                  className="h-9"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsUploadOpen(false)}>Annulla</Button>
            {selectedFileObj && (
              <Button 
                size="sm" 
                onClick={handleUploadFile}
                disabled={isUploading}
                className="bg-purple-700 hover:bg-purple-800 text-white font-medium text-xs gap-1.5"
              >
                {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                Salva File ed Spunta Automatica
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
