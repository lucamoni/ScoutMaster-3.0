'use client'

import { annualBoyUpdate, annualBoyCreate } from '@/lib/annualRoster/client'
import { useState, useEffect } from 'react'
import { loadAnnualDocuments, saveAnnualDocument, deleteAnnualDocument } from '@/lib/annualDocuments'
import { documentFileUrl } from '@/lib/annualDocumentsModel'
import { LegacyDocuments } from '@/components/documents/LegacyDocuments'
import { Database } from '@/types/database.types'
import { 
  Check, 
  X, 
  Search, 
  FileText, 
  ShieldCheck, 
  HeartPulse, 
  FileCheck, 
  MessageCircle, 
  Sparkles, 
  Upload, 
  Loader2, 
  Camera, 
  CheckCircle2, 
  Users, 
  Plus, 
  AlertTriangle,
  UserPlus,
  RefreshCw,
  Trash2,
  FolderArchive,
  Download,
  Eye,
  File,
  Paperclip,
  UserCheck,
  Info
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from 'sonner'

type Ragazzo = Database['public']['Tables']['ragazzi']['Row']
type RagazzoUpdate = Database['public']['Tables']['ragazzi']['Update']
type PrivacyField = 'foglio_privacy_firmato' | 'partecipazione_ci' | 'scheda_medica_ci' | 'partecipazione_ce' | 'scheda_medica_ce' | 'quota_censimento' | 'ricevuta_censimento'

type DocumentCategory = { key: string; label: string; system: boolean; active: boolean; deleted?: boolean; gestisciScadenza?: boolean; gestisciValidita?: boolean }

interface CustomDocPerRagazzo {
  ragazzo_id: string
  doc_id: string
  titolo: string
  consegnato: boolean
  scadenza?: string | null
  validita_tipo?: 'annual' | 'range' | 'forever' | null
  validita_dal?: string | null
  validita_al?: string | null
}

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
  importo_pagato?: number | null
  metodo_pagamento?: 'Contanti' | 'Bonifico' | 'Carta' | null
  scadenza?: string | null
  evento_id?: string | null
  tipo_evento?: 'CI' | 'CE' | null
}

export function PrivacyClient({ ragazzi: initialRagazzi, currentYear }: { ragazzi: Ragazzo[]; currentYear: string }) {
  const [ragazzi, setRagazzi] = useState<Ragazzo[]>(initialRagazzi)
  const [searchTerm, setSearchTerm] = useState('')
  const [categories, setCategories] = useState<DocumentCategory[]>([])
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false)
  const [newCategoryLabel, setNewCategoryLabel] = useState('')
  const [newCategoryExpiry, setNewCategoryExpiry] = useState(false)
  const [newCategoryValidity, setNewCategoryValidity] = useState(false)
  const [categorySettingsTarget, setCategorySettingsTarget] = useState<DocumentCategory | null>(null)
  const [categoryExpiryEnabled, setCategoryExpiryEnabled] = useState(false)
  const [categoryValidityEnabled, setCategoryValidityEnabled] = useState(false)
  const [statusEditor, setStatusEditor] = useState<{ ragazzo: Ragazzo; category: DocumentCategory } | null>(null)
  const [statusConsegna, setStatusConsegna] = useState(true)
  const [statusExpiry, setStatusExpiry] = useState('')
  const [statusValidityType, setStatusValidityType] = useState<'annual' | 'range' | 'forever'>('annual')
  const [statusValidityFrom, setStatusValidityFrom] = useState('')
  const [statusValidityTo, setStatusValidityTo] = useState('')
  const [categoryFileUploading, setCategoryFileUploading] = useState(false)
  const [categoriesLoading, setCategoriesLoading] = useState(false)
  const [validitaTipo, setValiditaTipo] = useState<'annual' | 'range' | 'forever'>('annual')
  const [validitaDal, setValiditaDal] = useState('')
  const [validitaAl, setValiditaAl] = useState('')
  const [tesseraScadenza, setTesseraScadenza] = useState('')

  // Documenti personalizzati per singolo ragazzo
  const [customDocs, setCustomDocs] = useState<CustomDocPerRagazzo[]>([])
  const [isAddCustomDocOpen, setIsAddCustomDocOpen] = useState(false)
  const [targetRagazzoForDoc, setTargetRagazzoForDoc] = useState<Ragazzo | null>(null)
  const [newCustomDocTitolo, setNewCustomDocTitolo] = useState('')

  // Archivio File Documenti Salvati (PDF / Immagini)
  const [archivedFiles, setArchivedFiles] = useState<ArchivedDocumentFile[]>([])
  const [legacyFiles, setLegacyFiles] = useState<ArchivedDocumentFile[]>([])
  const [legacyCustomDocs, setLegacyCustomDocs] = useState<CustomDocPerRagazzo[]>([])
  const [documentsError, setDocumentsError] = useState<string | null>(null)
  const [isArchivioModalOpen, setIsArchivioModalOpen] = useState(false)
  const [targetRagazzoForArchivio, setTargetRagazzoForArchivio] = useState<Ragazzo | null>(null)
  const [isUploadingToArchivio, setIsUploadingToArchivio] = useState(false)

  // Stato per Caricamento ed Analisi AI
  const [isAiUploadOpen, setIsAiUploadOpen] = useState(false)
  const [targetScoutForAi, setTargetScoutForAi] = useState<Ragazzo | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [scanResult, setScanResult] = useState<any>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>('foglio_privacy_firmato')
  const selectedCategoryConfig = categories.find(category => category.key === selectedCategory)
  const isTesseraSanitaria = /tessera[ _-]*sanitaria/i.test(`${selectedCategory} ${selectedCategoryConfig?.label || ''}`)
  const categoryUsesExpiry = selectedCategoryConfig?.gestisciScadenza === true || isTesseraSanitaria
  const categoryUsesValidity = selectedCategoryConfig?.gestisciValidita === true && !isTesseraSanitaria
  // Quando la categoria prevede entrambe le opzioni, la validità annuale vale già fino alla fine dell'anno scout: non serve una seconda data.
  const categoryExpiryRequired = categoryUsesExpiry && !(categoryUsesValidity && validitaTipo === 'annual')
  const [shouldUpdateAnagrafica, setShouldUpdateAnagrafica] = useState<boolean>(true)
  const [scannedFileObj, setScannedFileObj] = useState<File | null>(null)
  const [censusReceiptAmount, setCensusReceiptAmount] = useState('')
  const [censusReceiptMethod, setCensusReceiptMethod] = useState<'Contanti' | 'Bonifico' | 'Carta'>('Bonifico')

  // Stato per Azione di Gruppo / Squadriglia
  const [isBulkOpen, setIsBulkOpen] = useState(false)
  const [bulkSquadriglia, setBulkSquadriglia] = useState<string>('TUTTE')
  const [bulkField, setBulkField] = useState<PrivacyField>('foglio_privacy_firmato')
  const [bulkValue, setBulkValue] = useState<boolean>(true)
  const [isApplyingBulk, setIsApplyingBulk] = useState(false)

  useEffect(() => { setRagazzi(initialRagazzi) }, [initialRagazzi])
  useEffect(() => {
    let active = true
    fetch('/api/documenti-categorie', { cache: 'no-store' }).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Categorie non disponibili')
      if (active) setCategories(body.categories || [])
    }).catch(() => { if (active) toast.error('Impossibile caricare le categorie documentali') })
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    setCustomDocs([]); setArchivedFiles([]); setLegacyFiles([]); setLegacyCustomDocs([]); setDocumentsError(null)
    setIsAiUploadOpen(false); setIsArchivioModalOpen(false); setIsAddCustomDocOpen(false)
    setScanResult(null); setScannedFileObj(null)
    setTargetRagazzoForDoc(null); setTargetScoutForAi(null); setTargetRagazzoForArchivio(null)
    loadAnnualDocuments(currentYear).then(data => {
      if (!active) return
      setCustomDocs(data.customDocs); setArchivedFiles(data.archivedFiles)
      setLegacyFiles(data.legacyFiles); setLegacyCustomDocs(data.legacyCustomDocs)
    }).catch(() => { if (active) setDocumentsError('Impossibile caricare i documenti. Ricarica la pagina prima di modificarli.') })
    return () => { active = false }
  }, [currentYear])

  const persistCategories = async (next: DocumentCategory[]) => {
    setCategoriesLoading(true)
    try {
      const response = await fetch('/api/documenti-categorie', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ categories: next }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Categorie non salvate')
      setCategories(body.categories || next)
      toast.success('Categorie documentali aggiornate')
    } catch (error: any) { toast.error(error.message || 'Impossibile salvare le categorie') }
    finally { setCategoriesLoading(false) }
  }
  const addDocumentCategory = async () => {
    const label = newCategoryLabel.trim()
    if (!label) { toast.error('Inserisci il nome della categoria'); return }
    const base = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 45)
    if (!base) { toast.error('Nome categoria non valido'); return }
    if (categories.some(category => category.label.toLowerCase() === label.toLowerCase())) { toast.error('Questa categoria esiste già'); return }
    const key = 'custom_' + base
    if (categories.some(category => category.key === key)) { toast.error('Esiste già una categoria con questo nome'); return }
    const isHealthCard = /tessera[ _-]*sanitaria/i.test(label)
    const gestisciScadenza = isHealthCard || newCategoryExpiry
    const gestisciValidita = !isHealthCard && newCategoryValidity
    await persistCategories([...categories.filter(item => !item.deleted), { key, label, system: false, active: true, deleted: false, gestisciScadenza, gestisciValidita }])
    setNewCategoryLabel(''); setNewCategoryExpiry(false); setNewCategoryValidity(false)
  }
  const toggleDocumentCategory = (key: string) => {
    const category = categories.find(item => item.key === key)
    if (!category) return
    void persistCategories(categories.map(item => item.key === key ? { ...item, active: !item.active } : item))
  }
  const renameDocumentCategory = (key: string) => {
    const category = categories.find(item => item.key === key)
    if (!category) return
    const label = window.prompt('Nuovo nome della categoria', category.label)?.trim()
    if (!label || label === category.label) return
    if (categories.some(item => item.key !== key && !item.deleted && item.label.toLowerCase() === label.toLowerCase())) { toast.error('Esiste già una categoria con questo nome'); return }
    void persistCategories(categories.map(item => item.key === key ? { ...item, label } : item))
  }
  const removeDocumentCategory = (key: string) => {
    const category = categories.find(item => item.key === key)
    if (!category) return
    if (!confirm(`Eliminare la categoria “${category.label}”? I file già archiviati non verranno cancellati.`)) return
    const next = category.system ? categories.map(item => item.key === key ? { ...item, deleted: true, active: false } : item) : categories.filter(item => item.key !== key)
    void persistCategories(next)
  }
  const configureDocumentCategory = (key: string) => {
    const category = categories.find(item => item.key === key)
    if (!category) return
    const isHealthCard = /tessera[ _-]*sanitaria/i.test(`${category.key} ${category.label}`)
    setCategorySettingsTarget(category)
    setCategoryExpiryEnabled(isHealthCard || category.gestisciScadenza === true)
    setCategoryValidityEnabled(!isHealthCard && category.gestisciValidita === true)
  }
  const saveCategorySettings = async () => {
    if (!categorySettingsTarget) return
    const isHealthCard = /tessera[ _-]*sanitaria/i.test(`${categorySettingsTarget.key} ${categorySettingsTarget.label}`)
    await persistCategories(categories.map(item => item.key === categorySettingsTarget.key ? { ...item, gestisciScadenza: isHealthCard || categoryExpiryEnabled, gestisciValidita: !isHealthCard && categoryValidityEnabled } : item))
    setCategorySettingsTarget(null)
  }
  const openCategoryStatusEditor = (ragazzo: Ragazzo, category: DocumentCategory) => {
    const statusId = `category_${category.key}_${ragazzo.id}`
    const saved = customDocs.find(doc => doc.doc_id === statusId)
    const file = archivedFiles.find(item => item.ragazzo_id === ragazzo.id && item.tipo_documento === category.key)
    setStatusEditor({ ragazzo, category }); setStatusConsegna(true)
    setStatusExpiry(saved?.scadenza || file?.scadenza || '')
    setStatusValidityType(saved?.validita_tipo || file?.validita_tipo || 'annual')
    setStatusValidityFrom(saved?.validita_dal || file?.validita_dal || '')
    setStatusValidityTo(saved?.validita_al || file?.validita_al || '')
  }
  const handleCategoryFileUpload = async (file: File) => {
    if (!statusEditor) return
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/heic', 'image/heif']
    if (!allowed.includes(file.type)) { toast.error('Carica un PDF o una foto (JPG, PNG, WebP, HEIC)'); return }
    if (!file.size || file.size > 3 * 1024 * 1024) { toast.error('Il file deve essere massimo 3 MB'); return }
    const { ragazzo, category } = statusEditor
    setCategoryFileUploading(true)
    try {
      const fileUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('File non leggibile'))
        reader.onerror = () => reject(new Error('File non leggibile'))
        reader.readAsDataURL(file)
      })
      const isHealthCard = /tessera[ _-]*sanitaria/i.test(category.key + ' ' + category.label)
      await saveArchivedFileToDb({ id: crypto.randomUUID(), ragazzo_id: ragazzo.id, ragazzo_nome: ragazzo.nome + ' ' + ragazzo.cognome, titolo_documento: category.label, tipo_documento: category.key, file_name: file.name, file_url: fileUrl, mime_type: file.type, created_at: new Date().toISOString(), ...(isHealthCard && statusExpiry ? { scadenza: statusExpiry } : {}) })
      toast.success('File caricato per ' + category.label)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Caricamento del file non riuscito')
    } finally { setCategoryFileUploading(false) }
  }

  const saveCategoryStatus = async () => {
    if (!statusEditor) return
    const { ragazzo, category } = statusEditor
    const isHealthCard = /tessera[ _-]*sanitaria/i.test(`${category.key} ${category.label}`)
    const needsExpiry = isHealthCard || (category.gestisciScadenza === true && !(category.gestisciValidita === true && statusValidityType === 'annual'))
    const needsValidity = !isHealthCard && category.gestisciValidita === true
    if (statusConsegna && needsExpiry) {
      const parsed = new Date(`${statusExpiry}T00:00:00`)
      if (!statusExpiry || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== statusExpiry) { toast.error('Inserisci una data di scadenza valida'); return }
    }
    if (statusConsegna && needsValidity && statusValidityType === 'range') {
      const from = new Date(`${statusValidityFrom}T00:00:00`), to = new Date(`${statusValidityTo}T00:00:00`)
      if (!statusValidityFrom || !statusValidityTo || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) { toast.error('Controlla le date del periodo di validità'); return }
    }
    try {
      await saveCustomDocToDb({ ragazzo_id: ragazzo.id, doc_id: `category_${category.key}_${ragazzo.id}`, titolo: category.label, consegnato: statusConsegna, scadenza: needsExpiry && statusConsegna ? statusExpiry : null, ...(needsValidity ? { validita_tipo: statusConsegna ? statusValidityType : null, validita_dal: statusConsegna && statusValidityType === 'range' ? statusValidityFrom : null, validita_al: statusConsegna && statusValidityType === 'range' ? statusValidityTo : null } : {}) })
      setStatusEditor(null)
    } catch { toast.error(`Impossibile aggiornare ${category.label} per ${ragazzo.nome}`) }
  }
  const restoreDocumentCategory = (key: string) => void persistCategories(categories.map(item => item.key === key ? { ...item, deleted: false, active: true } : item))
  const moveDocumentCategory = (key: string, direction: -1 | 1) => {
    const visible = categories.filter(item => !item.deleted)
    const index = visible.findIndex(item => item.key === key)
    const target = index + direction
    if (index < 0 || target < 0 || target >= visible.length) return
    const reordered = [...visible]
    ;[reordered[index], reordered[target]] = [reordered[target], reordered[index]]
    void persistCategories([...reordered, ...categories.filter(item => item.deleted)])
  }

  const saveCustomDocToDb = async (item: CustomDocPerRagazzo) => {
    await saveAnnualDocument(currentYear, 'custom', item)
    setCustomDocs(previous => [...previous.filter(doc => doc.doc_id !== item.doc_id), item])
  }

  const saveArchivedFileToDb = async (item: ArchivedDocumentFile) => {
    await saveAnnualDocument(currentYear, 'file', item)
    setArchivedFiles(previous => [{ ...item, file_url: documentFileUrl(currentYear, item.id) }, ...previous.filter(file => file.id !== item.id)])
  }

  const cleanFileNameToTitle = (fileName: string) => {
    return fileName
      .replace(/\.[^/.]+$/, "")
      .replace(/[_-]/g, " ")
      .trim()
  }

  const handleAddCustomDocForScout = async () => {
    if (!targetRagazzoForDoc || !newCustomDocTitolo.trim()) {
      toast.error('Inserisci il nome del documento specifico')
      return
    }

    const newItem: CustomDocPerRagazzo = {
      ragazzo_id: targetRagazzoForDoc.id,
      doc_id: crypto.randomUUID(),
      titolo: newCustomDocTitolo.trim(),
      consegnato: false
    }

    try {
      await saveCustomDocToDb(newItem)
      toast.success(`Documento "${newItem.titolo}" aggiunto per ${targetRagazzoForDoc.nome}!`)
      setNewCustomDocTitolo('')
      setIsAddCustomDocOpen(false)
    } catch { toast.error('Documento non aggiunto. Riprova.') }
  }

  const toggleCustomDocStatus = async (docId: string) => {
    const item = customDocs.find(doc => doc.doc_id === docId)
    if (!item) return
    try { await saveCustomDocToDb({ ...item, consegnato: !item.consegnato }) }
    catch { toast.error('Stato del documento non salvato') }
  }

  const deleteCustomDoc = async (docId: string) => {
    try {
      await deleteAnnualDocument(currentYear, 'custom', docId)
      setCustomDocs(previous => previous.filter(doc => doc.doc_id !== docId))
      toast.success('Documento personalizzato rimosso')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Documento non eliminato') }
  }

  const handleDeleteArchivedFile = async (fileId: string) => {
    if (!confirm('Eliminare questo documento dall’archivio dell’anno selezionato?')) return
    try {
      const archived = archivedFiles.find(file => file.id === fileId)
      await deleteAnnualDocument(currentYear, 'file', fileId)
      setArchivedFiles(previous => previous.filter(file => file.id !== fileId))
      if (archived?.tipo_documento === 'ricevuta_censimento') {
        const { error } = await annualBoyUpdate(archived.ragazzo_id, { ricevuta_censimento: false }, currentYear)
        if (error) toast.warning('Documento eliminato, ma la flag censimento non è stata aggiornata')
        else setRagazzi(previous => previous.map(person => person.id === archived.ragazzo_id ? { ...person, ricevuta_censimento: false } : person))
      }
      toast.success('File rimosso dall’archivio')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'File non eliminato') }
  }

  const toggleStatus = async (
    id: string,
    field: PrivacyField,
    currentValue: boolean | null
  ) => {
    const newValue = !currentValue
    if (field === 'quota_censimento') { toast.info('Il pagamento del censimento si gestisce dalla sezione Censimento'); return }
    if (field === 'ricevuta_censimento') { toast.info('La flag della ricevuta si aggiorna automaticamente quando carichi o elimini il documento'); return }
    setRagazzi(prev => prev.map(r => r.id === id ? { ...r, [field]: newValue } : r))
    const { error } = await annualBoyUpdate(id, { [field]: newValue } as Database['public']['Tables']['ragazzi']['Update'], currentYear)
    if (error) {
      setRagazzi(prev => prev.map(r => r.id === id ? { ...r, [field]: currentValue } : r))
      toast.error('Impossibile salvare lo stato del documento')
    }
  }

  // Scansione ed Analisi IA Documento
  const handleFileUploadWithAi = async (file: File) => {
    if (!file.size || file.size > 3 * 1024 * 1024) {
      toast.error('Carica un documento o una foto di massimo 3 MB')
      return
    }
    setIsScanning(true)
    setScanResult(null)
    setScannedFileObj(file)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('year', currentYear)

    try {
      const res = await fetch('/api/ocr/documento', {
        method: 'POST',
        body: formData
      })
      const result = await res.json()

      if (!res.ok || result.error) {
        throw new Error(result.error || 'Errore durante l\'analisi del documento')
      }

      setScanResult(result)
      
      // Auto-seleziona la categoria basata sul riconoscimento IA
      if (result.extracted) {
        const ext = result.extracted
        if (ext.scheda_medica_ci || ext.tipo_documento_riconosciuto?.includes('Invernale')) {
          setSelectedCategory('scheda_medica_ci')
        } else if (ext.scheda_medica_ce || ext.tipo_documento_riconosciuto?.includes('Estivo')) {
          setSelectedCategory('scheda_medica_ce')
        } else if (/tessera[ _-]*sanitaria/i.test(ext.tipo_documento_riconosciuto || '')) {
          setSelectedCategory('tessera_sanitaria')
        } else if (ext.ricevuta_censimento || ext.tipo_documento_riconosciuto?.includes('Censimento')) {
          setSelectedCategory('ricevuta_censimento')
        } else {
          setSelectedCategory('foglio_privacy_firmato')
        }
      }

      toast.success('Documento analizzato con successo dall\'IA!')
    } catch (err: any) {
      toast.error(err.message || 'Impossibile estrarre i dati dal documento')
    } finally {
      setIsScanning(false)
    }
  }

  const autoArchiveScannedFile = async (ragazzoId: string, ragazzoNome: string, tipoDocLabel: string, extra: { importo_pagato?: number; metodo_pagamento?: 'Contanti' | 'Bonifico' | 'Carta'; validita_tipo?: 'annual' | 'range' | 'forever' | null; validita_dal?: string | null; validita_al?: string | null; scadenza?: string | null } = {}) => {
    if (!scannedFileObj) return
    if (!scannedFileObj.size || scannedFileObj.size > 3 * 1024 * 1024) throw new Error('Il documento deve avere una dimensione massima di 3 MB')
    const base64Url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('File non leggibile'))
      reader.onerror = () => reject(new Error('File non leggibile'))
      reader.readAsDataURL(scannedFileObj)
    })
    await saveArchivedFileToDb({
      id: selectedCategory === 'ricevuta_censimento' ? `census-${ragazzoId}` : crypto.randomUUID(), ragazzo_id: ragazzoId, ragazzo_nome: ragazzoNome,
      titolo_documento: `${tipoDocLabel} (${cleanFileNameToTitle(scannedFileObj.name)})`,
      tipo_documento: selectedCategory, file_name: scannedFileObj.name, file_url: base64Url,
      mime_type: scannedFileObj.type, created_at: new Date().toISOString(), ...extra
    })
  }

  // Salva Documento e Spunta Categoria Selezionata
  const handleSaveDocForTargetScout = async () => {
    const scout = targetScoutForAi || scanResult?.matchedScout
    if (!scout || !scanResult || !scanResult.extracted) return
    const ext = scanResult.extracted

    const updatePayload: RagazzoUpdate = {}
    const censusAmount = Number(censusReceiptAmount)
    if (categoryExpiryRequired && !tesseraScadenza) { toast.error('Inserisci la data di scadenza richiesta per questa categoria'); return }
    if (selectedCategory === 'ricevuta_censimento' && (!censusReceiptAmount.trim() || !Number.isFinite(censusAmount) || censusAmount < 0)) { toast.error('Inserisci l’importo effettivamente pagato per il censimento'); return }
    if (selectedCategory === 'ricevuta_censimento') { updatePayload.quota_censimento = true; updatePayload.importo_censimento = censusAmount; updatePayload.ricevuta_censimento = true }

    // Imposta la spunta per la categoria scelta dall'utente nella tendina
    const privacyField = selectedCategory as PrivacyField
    if (['foglio_privacy_firmato', 'partecipazione_ci', 'scheda_medica_ci', 'partecipazione_ce', 'scheda_medica_ce', 'ricevuta_censimento'].includes(privacyField)) {
      updatePayload[privacyField] = true
    }

    // Se l'utente vuole applicare anche i dati anagrafici estratti dall'IA
    if (shouldUpdateAnagrafica && ext) {
      if (ext.codice_fiscale) updatePayload.codice_fiscale = ext.codice_fiscale
      if (ext.data_nascita) updatePayload.data_nascita = ext.data_nascita
      if (ext.pattuglia) updatePayload.pattuglia = ext.pattuglia
      if (ext.telefono_ragazzo) updatePayload.telefono_ragazzo = ext.telefono_ragazzo
      if (ext.genitore_1_nome) updatePayload.genitore_1_nome = ext.genitore_1_nome
      if (ext.genitore_1_telefono) updatePayload.genitore_1_telefono = ext.genitore_1_telefono
      if (ext.genitore_2_nome) updatePayload.genitore_2_nome = ext.genitore_2_nome
      if (ext.genitore_2_telefono) updatePayload.genitore_2_telefono = ext.genitore_2_telefono
    }

    try {
      await autoArchiveScannedFile(scout.id, `${scout.nome} ${scout.cognome}`, getCategoryLabel(selectedCategory), { ...(selectedCategory === 'ricevuta_censimento' ? { importo_pagato: censusAmount, metodo_pagamento: censusReceiptMethod } : {}), validita_tipo: categoryUsesValidity ? validitaTipo : null, validita_dal: categoryUsesValidity && validitaTipo === 'range' ? validitaDal : null, validita_al: categoryUsesValidity && validitaTipo === 'range' ? validitaAl : null, ...(categoryExpiryRequired ? { scadenza: tesseraScadenza } : {}) })
      if (!['foglio_privacy_firmato', 'partecipazione_ci', 'scheda_medica_ci', 'partecipazione_ce', 'scheda_medica_ce', 'ricevuta_censimento', 'ricevuta_pagamento_ci', 'ricevuta_pagamento_ce', 'Certificato Medico'].includes(selectedCategory)) {
        const categoryDocId = `category_${selectedCategory}_${scout.id}`
        await saveCustomDocToDb({ ragazzo_id: scout.id, doc_id: categoryDocId, titolo: getCategoryLabel(selectedCategory), consegnato: true, ...(categoryExpiryRequired ? { scadenza: tesseraScadenza } : {}), ...(categoryUsesValidity ? { validita_tipo: validitaTipo, validita_dal: validitaTipo === 'range' ? validitaDal : null, validita_al: validitaTipo === 'range' ? validitaAl : null } : {}) })
      }
      if (Object.keys(updatePayload).length > 0) {
        const { error } = await annualBoyUpdate(scout.id, updatePayload, currentYear, selectedCategory === 'ricevuta_censimento' ? { method: censusReceiptMethod } : undefined)
        if (error) throw error
      }

      toast.success(`Documento per ${scout.nome} ${scout.cognome} salvato in "${getCategoryLabel(selectedCategory)}" ed anagrafica aggiornata!`)
      setRagazzi(prev => prev.map(r => r.id === scout.id ? { ...r, ...updatePayload } : r))
      setIsAiUploadOpen(false)
      setScanResult(null)
      setScannedFileObj(null)
      setCensusReceiptAmount('')
      setValiditaTipo('annual'); setValiditaDal(''); setValiditaAl(''); setTesseraScadenza('')
    } catch (err: any) {
      toast.error(err.message || 'Impossibile salvare il documento')
    }
  }

  const handleConfirmNewScoutFromOcr = async () => {
    if (!scanResult || !scanResult.extracted) return
    if (selectedCategory === 'ricevuta_censimento') { toast.error('Prima crea il ragazzo, poi registra il censimento dalla sezione Censimento con la relativa ricevuta'); return }
    if (categoryExpiryRequired && !tesseraScadenza) { toast.error('Inserisci la data di scadenza richiesta per questa categoria'); return }
    const ext = scanResult.extracted

    try {
      const newRagazzoPayload: Record<string, any> = {
        nome: ext.nome?.trim() || 'Sconosciuto',
        cognome: ext.cognome?.trim() || 'Sconosciuto',
        attivo: true,
        pattuglia: ext.pattuglia || null,
        sesso: ext.sesso || null,
        data_nascita: ext.data_nascita || null,
        codice_fiscale: ext.codice_fiscale || null,
        telefono_ragazzo: ext.telefono_ragazzo || null,
        genitore_1_nome: ext.genitore_1_nome || null,
        genitore_1_telefono: ext.genitore_1_telefono || null,
        genitore_2_nome: ext.genitore_2_nome || null,
        genitore_2_telefono: ext.genitore_2_telefono || null,
      }

      const { data, error } = await annualBoyCreate(newRagazzoPayload, currentYear)
      if (error) throw error

      await autoArchiveScannedFile(data.id, `${data.nome} ${data.cognome}`, getCategoryLabel(selectedCategory), { ...(categoryUsesValidity ? { validita_tipo: validitaTipo, validita_dal: validitaTipo === 'range' ? validitaDal : null, validita_al: validitaTipo === 'range' ? validitaAl : null } : {}), ...(categoryExpiryRequired ? { scadenza: tesseraScadenza } : {}) })
      const isSystemField = ['foglio_privacy_firmato', 'partecipazione_ci', 'scheda_medica_ci', 'partecipazione_ce', 'scheda_medica_ce'].includes(selectedCategory)
      if (!isSystemField && categories.some(category => category.key === selectedCategory && !category.deleted)) await saveCustomDocToDb({ ragazzo_id: data.id, doc_id: `category_${selectedCategory}_${data.id}`, titolo: getCategoryLabel(selectedCategory), consegnato: true, ...(categoryExpiryRequired ? { scadenza: tesseraScadenza } : {}), ...(categoryUsesValidity ? { validita_tipo: validitaTipo, validita_dal: validitaTipo === 'range' ? validitaDal : null, validita_al: validitaTipo === 'range' ? validitaAl : null } : {}) })
      const { data: updated, error: updateError } = isSystemField ? await annualBoyUpdate(data.id, { [selectedCategory]: true }, currentYear) : { data, error: null }
      if (updateError) throw updateError

      toast.success(`Nuovo ragazzo ${data.nome} ${data.cognome} aggiunto ed archiviato!`)
      setRagazzi(prev => [...prev.filter(person => person.id !== data.id), updated])
      setIsAiUploadOpen(false)
      setScanResult(null)
      setScannedFileObj(null)
      setValiditaTipo('annual'); setValiditaDal(''); setValiditaAl('')
    } catch (err: any) {
      toast.error(err.message || 'Impossibile creare il nuovo ragazzo')
    }
  }

  const handleApplyBulk = async () => {
    setIsApplyingBulk(true)
    try {
      if (bulkField === 'quota_censimento' || bulkField === 'ricevuta_censimento') { toast.error('Le quote e le ricevute censimento si aggiornano dal flusso dedicato'); return }
      const targetRagazzi = ragazzi.filter(r => bulkSquadriglia === 'TUTTE' || r.pattuglia === bulkSquadriglia)
      const targetIds = targetRagazzi.map(r => r.id)

      if (targetIds.length === 0) {
        toast.error('Nessun ragazzo trovato per la squadriglia selezionata')
        return
      }

      const results = await Promise.all(targetIds.map(id => annualBoyUpdate(id, { [bulkField]: bulkValue }, currentYear)))
      const saved = new Map(results.flatMap(result => result.data ? [[result.data.id, result.data] as const] : []))
      setRagazzi(previous => previous.map(person => saved.get(person.id) || person))
      const error = results.find(result => result.error)?.error
      if (error) throw new Error(`${targetIds.length - saved.size} ragazzi non aggiornati. ${error.message}`)

      toast.success(`Aggiornati ${targetIds.length} ragazzi per la squadriglia ${bulkSquadriglia}!`)
      setIsBulkOpen(false)
    } catch (err: any) {
      toast.error(err.message || 'Errore durante l\'aggiornamento di gruppo')
    } finally {
      setIsApplyingBulk(false)
    }
  }

  const visibleCategories = categories.filter(category => category.active && !category.deleted)

  const hasArchivedFile = (ragazzoId: string, fieldType: PrivacyField) => {
    return archivedFiles.some(af => af.ragazzo_id === ragazzoId && (af.tipo_documento === fieldType || af.tipo_documento.includes(fieldType)))
  }

  const getCategoryLabel = (catKey: string) => {
    const configured = categories.find(category => category.key === catKey)
    if (configured?.label) return configured.label
    switch (catKey) {
      case 'foglio_privacy_firmato': return 'Modulo Privacy AGESCI'
      case 'partecipazione_ci': return 'Autorizzazione Campo Invernale'
      case 'scheda_medica_ci': return 'Scheda Medica Campo Invernale'
      case 'partecipazione_ce': return 'Autorizzazione Campo Estivo'
      case 'scheda_medica_ce': return 'Scheda Medica Campo Estivo'
      case 'ricevuta_censimento': return 'Ricevuta Censimento'
      default: return categories.find(category => category.key === catKey)?.label || 'Certificato Medico / Altro Documento'
    }
  }

  const renderCell = (r: Ragazzo, field: PrivacyField) => {
    const value = field === 'ricevuta_censimento' ? hasArchivedFile(r.id, 'ricevuta_censimento') : r[field] as boolean | null
    const hasFile = hasArchivedFile(r.id, field)

    return (
      <button 
        onClick={() => toggleStatus(r.id, field, value)}
        className={cn(
          "w-full h-full min-h-[44px] flex flex-col items-center justify-center transition-colors hover:opacity-80 cursor-pointer border-r border-slate-100 last:border-r-0 relative group p-1",
          value ? (hasFile ? "bg-emerald-50 text-emerald-600 font-bold" : "bg-amber-50 text-amber-600 font-bold") : "bg-rose-50/60 text-rose-400"
        )}
        title={
          value 
            ? (hasFile ? "Consegnato + File in Archivio (clicca per modificare)" : "⚠️ CONSEGNATO MA FILE NON ANCORA CARICATO (clicca per modificare)") 
            : "Mancante (clicca per consegnare)"
        }
      >
        {value ? (
          <>
            <Check className="h-5 w-5 stroke-[2.5]" />
            {!hasFile ? (
              <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-1 rounded flex items-center gap-0.5 mt-0.5">
                <AlertTriangle className="w-2.5 h-2.5 text-amber-600" /> No File
              </span>
            ) : (
              <span className="text-[9px] font-medium text-emerald-700 flex items-center gap-0.5 mt-0.5">
                <Paperclip className="w-2.5 h-2.5" /> PDF
              </span>
            )}
          </>
        ) : (
          <X className="h-5 w-5 opacity-60" />
        )}
      </button>
    )
  }

  const renderCategoryCell = (r: Ragazzo, category: DocumentCategory) => {
    if (category.key === 'ricevuta_pagamento_ci') return <td key={category.key} className="p-0">{renderEventReceiptCell(r, 'CI')}</td>
    if (category.key === 'ricevuta_pagamento_ce') return <td key={category.key} className="p-0">{renderEventReceiptCell(r, 'CE')}</td>
    const systemFields: PrivacyField[] = ['foglio_privacy_firmato', 'partecipazione_ci', 'scheda_medica_ci', 'partecipazione_ce', 'scheda_medica_ce', 'ricevuta_censimento']
    if (systemFields.includes(category.key as PrivacyField)) return <td key={category.key} className="p-0">{renderCell(r, category.key as PrivacyField)}</td>
    const files = archivedFiles.filter(file => file.ragazzo_id === r.id && file.tipo_documento === category.key)
    const statusId = `category_${category.key}_${r.id}`
    const savedStatus = customDocs.find(doc => doc.doc_id === statusId)
    const metadataSource = { ...files[0], ...savedStatus }
    const status = savedStatus?.consegnato ?? files.length > 0
    const validityLabel = metadataSource?.validita_tipo === 'forever' ? 'Per sempre' : metadataSource?.validita_tipo === 'range' ? `Dal ${metadataSource.validita_dal || '?'} al ${metadataSource.validita_al || '?'}` : metadataSource?.validita_tipo === 'annual' ? 'Anno scout' : ''
    const metadataLabel = [metadataSource?.scadenza ? `Scad. ${new Date(`${metadataSource.scadenza}T00:00:00`).toLocaleDateString('it-IT')}` : '', validityLabel].filter(Boolean).join(' · ')
    return <td key={category.key} className="p-0"><button type="button" onClick={() => openCategoryStatusEditor(r, category)} className={cn('w-full min-h-[44px] flex flex-col items-center justify-center border-r border-slate-100', status ? (files.length ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700') : 'bg-rose-50/60 text-rose-400')} title={status ? 'Apri i dettagli e modifica la consegna' : 'Segna come consegnato, anche senza allegare un file'}>{status ? <><Check className="h-5 w-5"/><span className="text-[9px]">{files.length ? `${files.length} file` : 'No File'}</span>{metadataLabel && <span className="text-[9px] leading-tight text-center px-1">{metadataLabel}</span>}</> : <X className="h-4 w-4"/>}</button></td>
  }

  const renderEventReceiptCell = (r: Ragazzo, tipoEvento: 'CI' | 'CE') => {
    const files = archivedFiles.filter(file => file.ragazzo_id === r.id && file.tipo_evento === tipoEvento && file.tipo_documento === `ricevuta_pagamento_${tipoEvento.toLowerCase()}`)
    return <div className={cn('min-h-[44px] flex flex-col items-center justify-center text-xs font-semibold', files.length ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50/60 text-rose-400')} title={files.length ? `${files.length} ricevuta/e del campo archiviate` : 'Ricevuta del campo non caricata'}>
      {files.length ? <><Check className="h-5 w-5" /><span className="text-[9px]">{files.length} file</span></> : <X className="h-5 w-5 opacity-60" />}
    </div>
  }

  const filteredRagazzi = ragazzi.filter(r => {
    const name = `${r.nome || ''} ${r.cognome || ''} ${r.pattuglia || ''}`.toLowerCase()
    return name.includes(searchTerm.toLowerCase())
  })

  const pattuglie = Array.from(new Set(ragazzi.map(r => r.pattuglia).filter(Boolean))) as string[]

  const totale = ragazzi.length || 1
  const privacyFirmati = ragazzi.filter(r => r.foglio_privacy_firmato).length
  const schedeMedicheCI = ragazzi.filter(r => r.scheda_medica_ci).length
  const schedeMedicheCE = ragazzi.filter(r => r.scheda_medica_ce).length
  const ricevuteCensimento = new Set(archivedFiles.filter(file => file.tipo_documento === 'ricevuta_censimento').map(file => file.ragazzo_id)).size

  const getWhatsAppReminder = (r: Ragazzo) => {
    const telefono = r.genitore_1_telefono || r.genitore_2_telefono || r.telefono_ragazzo
    if (!telefono) return null

    const mancanti: string[] = []
    if (!r.foglio_privacy_firmato) mancanti.push("Foglio Privacy AGESCI")
    if (!r.scheda_medica_ci) mancanti.push("Scheda Medica Campo Invernale")
    if (!r.scheda_medica_ce) mancanti.push("Scheda Medica Campo Estivo")
    if (!r.ricevuta_censimento) mancanti.push("Modulo Censimento")

    if (mancanti.length === 0) return null

    const cleanPhone = telefono.replace(/\D/g, '')
    const finalPhone = cleanPhone.startsWith('39') ? cleanPhone : '39' + cleanPhone
    const testo = `Ciao! Ti ricordiamo che per l'iscrizione ed le attività scout di ${r.nome} mancano ancora i seguenti documenti:\n${mancanti.map(m => `- ${m}`).join('\n')}\n\nGrazie per la collaborazione! Staff Reparto AGESCI.`

    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(testo)}`
  }

  // Estrae i dati anagrafici utili per la preview nel box
  const hasExtractedAnagrafica = (ext: any) => {
    if (!ext) return false
    return !!(ext.codice_fiscale || ext.data_nascita || ext.pattuglia || ext.telefono_ragazzo || ext.genitore_1_nome || ext.genitore_1_telefono || ext.genitore_2_nome || ext.genitore_2_telefono)
  }

  return (
    <div className="space-y-4 md:space-y-6 max-w-7xl mx-auto min-w-0">
      {documentsError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm">{documentsError}</p>}
      {/* Intestazione */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 md:w-8 md:h-8 shrink-0 text-agesci-blue" />
            Documenti & Privacy Reparto
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestisci le consegne, assegna le categorie ai documenti e controlla l'estrazione anagrafica IA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => { setTargetRagazzoForArchivio(null); setIsArchivioModalOpen(true); }} variant="outline" className="border-slate-300 text-slate-800 hover:bg-slate-50 gap-2 font-medium text-xs">
            <FolderArchive className="w-4 h-4 text-purple-600" /> Archivio Digitale ({archivedFiles.length})
          </Button>

          <Button onClick={() => setIsCategoriesOpen(true)} variant="outline" className="border-slate-300 text-slate-800 hover:bg-slate-50 gap-2 font-medium text-xs"><FileText className="w-4 h-4 text-purple-600" /> Categorie documenti</Button>
          <Button onClick={() => setIsBulkOpen(true)} variant="outline" className="border-slate-300 text-slate-800 hover:bg-slate-50 gap-2 font-medium text-xs">
            <Users className="w-4 h-4 text-agesci-blue" /> Azione Squadriglia
          </Button>
        </div>
      </div>

      {/* KPI Cards Bento Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white border border-slate-200/80 rounded-xl p-3 md:p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Modulo Privacy</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl md:text-2xl font-bold text-slate-900 tabular-nums">
            {privacyFirmati} <span className="text-xs text-slate-400 font-normal">/ {totale}</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${(privacyFirmati / totale) * 100}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-3 md:p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Medica C. Invernale</span>
            <HeartPulse className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl md:text-2xl font-bold text-slate-900 tabular-nums">
            {schedeMedicheCI} <span className="text-xs text-slate-400 font-normal">/ {totale}</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-sky-500 h-full rounded-full" style={{ width: `${(schedeMedicheCI / totale) * 100}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-3 md:p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Medica C. Estivo</span>
            <HeartPulse className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl md:text-2xl font-bold text-slate-900 tabular-nums">
            {schedeMedicheCE} <span className="text-xs text-slate-400 font-normal">/ {totale}</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-amber-500 h-full rounded-full" style={{ width: `${(schedeMedicheCE / totale) * 100}%` }} />
          </div>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl p-3 md:p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Ricevute Censimento</span>
            <FileCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl md:text-2xl font-bold text-slate-900 tabular-nums">
            {ricevuteCensimento} <span className="text-xs text-slate-400 font-normal">/ {totale}</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-purple-500 h-full rounded-full" style={{ width: `${(ricevuteCensimento / totale) * 100}%` }} />
          </div>
        </div>
      </div>

      {/* Barra di ricerca */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <Input 
          placeholder="Cerca per nome o pattuglia..." 
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="pl-9 h-11 bg-white text-base md:text-sm"
        />
      </div>
      
      {/* Tabella Registri Documenti */}
      <div className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
        <p className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600 xl:hidden">Scorri verso destra per vedere tutti i documenti e le azioni. Il nome resta sempre visibile.</p>
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[1300px] border-separate border-spacing-0 text-sm text-left">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="sticky left-0 z-20 w-36 min-w-36 max-w-36 bg-slate-50 px-3 py-3 border-r border-slate-200/80 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.15)] md:w-48 md:min-w-48 md:max-w-48">Esploratore / Guida</th>
                {visibleCategories.map(category => <th key={category.key} className="px-3 py-3 text-center border-r border-slate-200/80 min-w-24">{category.label}</th>)}
                <th className="px-3 py-3 border-r border-slate-200/80">Documenti Specifici / Caricamento AI Singolo</th>
                <th className="px-3 py-3 text-center w-16">WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRagazzi.map((r, i) => {
                const waLink = getWhatsAppReminder(r)
                const ragazzoCustomDocs = customDocs.filter(cd => cd.ragazzo_id === r.id && !cd.doc_id.startsWith('category_'))
                const ragazzoArchivedFiles = archivedFiles.filter(af => af.ragazzo_id === r.id)

                return (
                  <tr key={r.id} className={cn("hover:bg-slate-50/80 transition-colors", i % 2 === 0 ? "bg-white" : "bg-slate-50/40")}>
                    <td className="sticky left-0 z-10 w-36 min-w-36 max-w-36 bg-white px-3 py-2.5 border-r border-slate-200 font-medium shadow-[2px_0_4px_-2px_rgba(15,23,42,0.15)] md:w-48 md:min-w-48 md:max-w-48">
                      <div className="break-words font-semibold text-slate-900">{r.nome} {r.cognome}</div>
                      <div className="text-xs text-slate-500 font-normal">{r.pattuglia || 'Nessuna Pattuglia'}</div>
                    </td>
                    {visibleCategories.map(category => renderCategoryCell(r, category))}

                    {/* Colonna Documenti Personalizzati & Azioni Caricamento AI per Persona */}
                    <td className="min-w-64 px-3 py-2 border-r border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* PULSANTE DEDICATO CARICAMENTO AI PER SINGOLO RAGAZZO */}
                        <Button 
                          size="sm" 
                          onClick={() => { setTargetScoutForAi(r); setIsAiUploadOpen(true); }}
                          className="h-11 md:h-7 text-xs md:text-[11px] bg-agesci-blue hover:bg-agesci-blue-light text-white font-medium px-2.5 shadow-2xs gap-1"
                        >
                          <Sparkles className="w-3 h-3 text-amber-400" /> Carica / Modifica Doc (AI)
                        </Button>

                        {ragazzoCustomDocs.map(cd => (
                          <Badge 
                            key={cd.doc_id}
                            variant="outline"
                            onClick={() => toggleCustomDocStatus(cd.doc_id)}
                            className={cn(
                              "cursor-pointer text-xs font-semibold py-1 px-2.5 gap-1 transition-colors",
                              cd.consegnato 
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300" 
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            )}
                          >
                            {cd.consegnato ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                            <span>{cd.titolo}</span>
                            <Trash2 
                              className="w-3 h-3 text-slate-400 hover:text-rose-600 ml-1" 
                              onClick={(e) => { e.stopPropagation(); deleteCustomDoc(cd.doc_id); }}
                            />
                          </Badge>
                        ))}

                        {ragazzoArchivedFiles.map(af => (
                          <Badge 
                            key={af.id} 
                            variant="secondary"
                            className="bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-medium gap-1 py-1 px-2 cursor-pointer hover:bg-purple-100"
                            onClick={() => { setTargetRagazzoForArchivio(r); setIsArchivioModalOpen(true); }}
                          >
                            <File className="w-3 h-3 text-purple-600" />
                            <span className="truncate max-w-[110px]">{af.titolo_documento}</span>
                          </Badge>
                        ))}

                        <Button 
                          variant="ghost" 
                          size="sm" 
                          onClick={() => { setTargetRagazzoForDoc(r); setIsAddCustomDocOpen(true); }}
                          className="h-11 md:h-7 text-xs md:text-[11px] text-agesci-blue hover:bg-sky-50 px-2 font-medium border border-dashed border-sky-300"
                        >
                          <Plus className="w-3 h-3 mr-1" /> Doc Specifico
                        </Button>
                      </div>
                    </td>

                    <td className="p-2 text-center">
                      {waLink ? (
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-11 w-11 md:h-8 md:w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                          onClick={() => window.open(waLink, '_blank')}
                          title="Invia sollecito documenti su WhatsApp"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </Button>
                      ) : (
                        <Check className="w-4 h-4 text-emerald-500 mx-auto opacity-50" />
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={isCategoriesOpen} onOpenChange={setIsCategoriesOpen}>
        <DialogContent className="sm:max-w-[680px] max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Gestione categorie documentali</DialogTitle><DialogDescription>Modifica nomi, attiva o elimina categorie e cambia l’ordine con le frecce. I file già archiviati non vengono cancellati.</DialogDescription></DialogHeader>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Plus className="h-4 w-4 text-indigo-600"/> Crea una nuova categoria</div>
            <div className="flex flex-col sm:flex-row gap-2"><Input value={newCategoryLabel} onChange={event => setNewCategoryLabel(event.target.value)} placeholder="Nome documento (es. Certificato piscina)" maxLength={80} className="bg-white"/><Button onClick={addDocumentCategory} disabled={categoriesLoading || !newCategoryLabel.trim()}><Plus className="w-4 h-4 mr-1"/>Aggiungi</Button></div>
            {/tessera[ _-]*sanitaria/i.test(newCategoryLabel) ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><strong>Tessera sanitaria:</strong> verrà richiesta soltanto la data di scadenza.</div> : <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-xl border bg-white p-3 cursor-pointer"><input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" checked={newCategoryValidity} onChange={event => setNewCategoryValidity(event.target.checked)}/><span><span className="block text-sm font-medium text-slate-800">Periodo di validità</span><span className="block text-xs text-slate-500">Anno scout, intervallo di date o per sempre.</span></span></label>
              <label className="flex items-start gap-3 rounded-xl border bg-white p-3 cursor-pointer"><input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" checked={newCategoryExpiry} onChange={event => setNewCategoryExpiry(event.target.checked)}/><span><span className="block text-sm font-medium text-slate-800">Data di scadenza</span><span className="block text-xs text-slate-500">Una data precisa entro cui aggiornare il documento.</span></span></label>
            </div>}
            <p className="text-[11px] text-slate-500">Puoi attivare solo ciò che serve: le stesse richieste verranno applicate a tutti i ragazzi per questa categoria.</p>
          </div>
          <div className="space-y-2">{categories.map((category, index) => <div key={category.key} className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3", category.deleted && "opacity-60 bg-slate-50")}>
            <div className="min-w-0 flex-1"><div className="font-medium text-sm">{category.label}</div><div className="text-xs text-slate-500">{category.system ? 'Categoria standard' : 'Categoria personalizzata'} · {category.deleted ? 'Eliminata' : category.active ? 'Attiva' : 'Disattivata'}</div>{!category.deleted && <div className="mt-1 flex flex-wrap gap-1.5">{category.gestisciScadenza || /tessera[ _-]*sanitaria/i.test(`${category.key} ${category.label}`) ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">Scadenza</Badge> : null}{category.gestisciValidita && !/tessera[ _-]*sanitaria/i.test(`${category.key} ${category.label}`) ? <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-800">Validità</Badge> : null}{!category.gestisciScadenza && !category.gestisciValidita && !/tessera[ _-]*sanitaria/i.test(`${category.key} ${category.label}`) ? <Badge variant="outline">Solo spunta OK</Badge> : null}</div>}</div>
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {!category.deleted && <><Button size="icon" variant="outline" title="Sposta su" disabled={categoriesLoading || index === 0} onClick={() => moveDocumentCategory(category.key, -1)}>↑</Button><Button size="icon" variant="outline" title="Sposta giù" disabled={categoriesLoading || index === categories.filter(item => !item.deleted).length - 1} onClick={() => moveDocumentCategory(category.key, 1)}>↓</Button><Button size="sm" variant="outline" disabled={categoriesLoading} onClick={() => renameDocumentCategory(category.key)}>Rinomina</Button><Button size="sm" variant="outline" disabled={categoriesLoading} onClick={() => configureDocumentCategory(category.key)}>Regole</Button><Button size="sm" variant="outline" disabled={categoriesLoading} onClick={() => toggleDocumentCategory(category.key)}>{category.active ? 'Disattiva' : 'Attiva'}</Button><Button size="icon" variant="ghost" className="text-rose-600" disabled={categoriesLoading} title="Elimina categoria" onClick={() => removeDocumentCategory(category.key)}><Trash2 className="w-4 h-4"/></Button></>}
              {category.deleted && <Button size="sm" variant="outline" disabled={categoriesLoading} onClick={() => restoreDocumentCategory(category.key)}>Ripristina</Button>}
            </div></div>)}</div>
          <DialogFooter><Button variant="outline" onClick={() => setIsCategoriesOpen(false)}>Chiudi</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!categorySettingsTarget} onOpenChange={open => { if (!open) setCategorySettingsTarget(null) }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader><DialogTitle>Regole per {categorySettingsTarget?.label}</DialogTitle><DialogDescription>Decidi quali informazioni chiedere ogni volta che segni questo documento come consegnato, anche senza allegare un file.</DialogDescription></DialogHeader>
          {/tessera[ _-]*sanitaria/i.test(`${categorySettingsTarget?.key || ''} ${categorySettingsTarget?.label || ''}`) ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="font-semibold text-amber-950">Tessera sanitaria</div><p className="mt-1 text-sm text-amber-900">Per questo documento viene richiesta soltanto la data di scadenza. Non è prevista una validità annuale.</p></div> : <div className="space-y-3">
            <label className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer"><input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" checked={categoryValidityEnabled} onChange={event => setCategoryValidityEnabled(event.target.checked)}/><span><span className="block font-medium text-sm">Richiedi il periodo di validità</span><span className="block text-xs text-slate-500 mt-1">Potrai scegliere anno scout, date dal/al oppure per sempre.</span></span></label>
            <label className="flex items-start gap-3 rounded-xl border p-4 cursor-pointer"><input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" checked={categoryExpiryEnabled} onChange={event => setCategoryExpiryEnabled(event.target.checked)}/><span><span className="block font-medium text-sm">Richiedi una data di scadenza</span><span className="block text-xs text-slate-500 mt-1">Verrà mostrata nella casella del ragazzo per ricordare quando rinnovare il documento.</span></span></label>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setCategorySettingsTarget(null)}>Annulla</Button><Button onClick={saveCategorySettings} disabled={categoriesLoading}>{categoriesLoading ? 'Salvataggio…' : 'Salva regole'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!statusEditor} onOpenChange={open => { if (!open) setStatusEditor(null) }}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FileCheck className="h-5 w-5 text-indigo-600"/> {statusEditor?.category.label}</DialogTitle><DialogDescription>Per {statusEditor?.ragazzo.nome} {statusEditor?.ragazzo.cognome}. La consegna cartacea e il file digitale sono gestiti separatamente: carica qui il documento e mantieni la spunta cartacea già registrata.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            {/tessera[ _-]*sanitaria/i.test((statusEditor?.category.key || '') + ' ' + (statusEditor?.category.label || '')) ? <div className="rounded-xl border bg-slate-50 p-3"><div className="text-sm font-medium text-slate-800">Consegna cartacea</div><div className="text-sm text-emerald-700 font-semibold mt-1">✓ Già registrata</div><p className="text-xs text-slate-500 mt-1">Questa spunta non sostituisce il file digitale.</p></div> : <div className="rounded-xl border bg-slate-50 p-3 flex items-center justify-between gap-3"><div><div className="text-sm font-medium text-slate-800">Documento consegnato</div><div className="text-xs text-slate-500">La spunta verrà aggiornata nella tabella.</div></div><Button size="sm" variant={statusConsegna ? "default" : "outline"} onClick={() => setStatusConsegna(!statusConsegna)}>{statusConsegna ? '✓ Sì, consegnato' : 'No, non consegnato'}</Button></div>}
            {statusEditor && <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3"><div><div className="font-medium text-sm text-slate-900">File digitale</div><p className="text-xs text-slate-600 mt-1">Carica il PDF o la foto del documento. La consegna cartacea resta indipendente.</p></div><label className="inline-flex items-center gap-2 rounded-lg bg-slate-900 text-white px-3 py-2 text-sm cursor-pointer"><Upload className="h-4 w-4"/>{categoryFileUploading ? 'Caricamento…' : 'Carica PDF o foto'}<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif" className="sr-only" disabled={categoryFileUploading} onChange={event => { const file = event.target.files?.[0]; if (file) void handleCategoryFileUpload(file); event.currentTarget.value = '' }}/></label>{archivedFiles.filter(file => file.ragazzo_id === statusEditor.ragazzo.id && file.tipo_documento === statusEditor.category.key).map(file => <div key={file.id} className="flex items-center justify-between gap-2 rounded-lg border bg-white p-2"><div className="min-w-0"><div className="text-xs font-medium truncate">{file.file_name}</div><div className="text-[11px] text-emerald-700">File caricato</div></div><Button size="sm" variant="ghost" className="text-rose-600" onClick={() => void handleDeleteArchivedFile(file.id)}><Trash2 className="h-4 w-4"/> Elimina</Button></div>)}{statusEditor && !archivedFiles.some(file => file.ragazzo_id === statusEditor.ragazzo.id && file.tipo_documento === statusEditor.category.key) && <p className="text-xs text-amber-700">No File: il documento digitale non è ancora stato caricato.</p>}</div>}
            {statusConsegna && statusEditor && (statusEditor.category.gestisciScadenza || /tessera[ _-]*sanitaria/i.test(`${statusEditor.category.key} ${statusEditor.category.label}`)) && (/tessera[ _-]*sanitaria/i.test(`${statusEditor.category.key} ${statusEditor.category.label}`) || !(statusEditor.category.gestisciValidita && statusValidityType === 'annual')) && <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="font-medium text-sm text-amber-950">Data di scadenza</div><p className="text-xs text-amber-800">Inserisci la data riportata sul documento.</p><Input type="date" value={statusExpiry} onChange={event => setStatusExpiry(event.target.value)} className="bg-white"/></div>}
            {statusConsegna && statusEditor && statusEditor.category.gestisciValidita && !/tessera[ _-]*sanitaria/i.test(`${statusEditor.category.key} ${statusEditor.category.label}`) && <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4"><div><div className="font-medium text-sm text-indigo-950">Periodo di validità</div><p className="text-xs text-indigo-800 mt-1">Scegli come deve essere considerato valido questo documento.</p></div>
              <Select value={statusValidityType} onValueChange={value => setStatusValidityType((value || 'annual') as 'annual' | 'range' | 'forever')}><SelectTrigger className="bg-white"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="annual">Per l’anno scout</SelectItem><SelectItem value="range">Da una data a un’altra</SelectItem><SelectItem value="forever">Senza scadenza (per sempre)</SelectItem></SelectContent></Select>
              {statusValidityType === 'range' && <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label>Valido dal</Label><Input type="date" value={statusValidityFrom} onChange={event => setStatusValidityFrom(event.target.value)} className="bg-white"/></div><div className="space-y-1"><Label>Valido fino al</Label><Input type="date" value={statusValidityTo} onChange={event => setStatusValidityTo(event.target.value)} className="bg-white"/></div></div>}
              {statusValidityType === 'annual' && statusEditor.category.gestisciScadenza && <p className="text-xs text-indigo-800">La validità termina automaticamente alla fine dell’anno scout: non serve inserire un’altra data di scadenza.</p>}
            </div>}
            <p className="text-xs text-slate-500">La spunta e le date vengono salvate anche senza allegato. Il file resta da caricare e sarà indicato come No File.</p>
          </div>
          <DialogFooter className="flex-col-reverse sm:flex-row"><Button variant="outline" onClick={() => setStatusEditor(null)}>Annulla</Button><Button onClick={saveCategoryStatus}>Salva</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isAiUploadOpen} onOpenChange={open => { setIsAiUploadOpen(open); if (!open) { setValiditaTipo('annual'); setValiditaDal(''); setValiditaAl(''); setTesseraScadenza('') } }}>
        <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-purple-900">
              <Sparkles className="w-5 h-5 text-amber-500" />
              {targetScoutForAi ? `Carica / Modifica Documento AI per ${targetScoutForAi.nome} ${targetScoutForAi.cognome}` : 'Inserisci Documento Generale AI'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Seleziona la foto o il PDF del documento. Gemini Vision AI analizzerà i dati e ti consentirà di scegliere la Categoria di assegnazione!
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="border-2 border-dashed border-purple-200 rounded-xl p-6 text-center hover:border-purple-500 transition-colors bg-purple-50/50">
              {isScanning ? (
                <div className="flex flex-col items-center justify-center space-y-2 py-4">
                  <Loader2 className="w-8 h-8 animate-spin text-purple-700" />
                  <span className="text-sm font-semibold text-purple-900">Analisi Gemini Vision IA in corso...</span>
                  <span className="text-xs text-slate-500">Riconoscimento testo ed estrazione dati anagrafici...</span>
                </div>
              ) : (
                <label className="cursor-pointer flex flex-col items-center justify-center space-y-2">
                  <Camera className="w-10 h-10 text-purple-600" />
                  <span className="text-sm font-semibold text-purple-950">Scatta foto o seleziona un file</span>
                  <span className="text-xs text-slate-400">Supporta JPG, PNG, PDF (Privacy, Schede Mediche, Tessere)</span>
                  <input 
                    type="file" 
                    accept="image/*,application/pdf" 
                    className="hidden" 
                    onChange={e => {
                      if (e.target.files?.[0]) handleFileUploadWithAi(e.target.files[0])
                    }} 
                  />
                </label>
              )}
            </div>

            {categoryUsesValidity && <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
              <Label className="font-semibold text-xs">Validità del documento</Label>
              <Select value={validitaTipo} onValueChange={value => setValiditaTipo((value || 'annual') as 'annual' | 'range' | 'forever')}>
                <SelectTrigger className="h-9 bg-white"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="annual">Valido per l’anno scout</SelectItem><SelectItem value="range">Valido dal… al…</SelectItem><SelectItem value="forever">Valido per sempre</SelectItem></SelectContent>
              </Select>
              {validitaTipo === 'range' && <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Dal</Label><Input type="date" value={validitaDal} onChange={event => setValiditaDal(event.target.value)} /></div><div className="space-y-1"><Label>Al</Label><Input type="date" value={validitaAl} onChange={event => setValiditaAl(event.target.value)} /></div></div>}
              <p className="text-[11px] text-slate-500">La validità viene richiesta perché prevista dalla configurazione di questa categoria.</p>
            </div>}
            {categoryUsesExpiry && !isTesseraSanitaria && <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3"><Label>Data di scadenza</Label><Input type="date" value={tesseraScadenza} onChange={event => setTesseraScadenza(event.target.value)} className="h-9 bg-white" /></div>}

            {/* DOPO L'ANALISI: SELEZIONE CATEGORIA + SPECCHIETTO ANAGRAFICA */}
            {scanResult && scanResult.extracted && (
              <div className="space-y-4 pt-2">
                {/* TENDINA SELEZIONE CATEGORIA DOCUMENTO */}
                <div className="space-y-1.5 bg-purple-50 p-3.5 rounded-xl border border-purple-200">
                  <Label className="font-bold text-purple-950 flex items-center gap-1.5 text-xs">
                    <FileText className="w-4 h-4 text-purple-700" /> Categoria / Casella Documento da Assegnare:
                  </Label>
                  <Select value={selectedCategory} onValueChange={(value) => setSelectedCategory(value ?? 'foglio_privacy_firmato')}>
                    <SelectTrigger className="h-9 bg-white font-medium">
                      <SelectValue placeholder="Seleziona Categoria Documento" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.filter(category => category.active && !category.deleted && category.key !== 'ricevuta_pagamento_ci' && category.key !== 'ricevuta_pagamento_ce').map(category => <SelectItem key={category.key} value={category.key}>{category.label}</SelectItem>)}
                      <SelectItem value="Certificato Medico">Certificato Medico / Altro Documento</SelectItem>
                      <SelectItem value="tessera_sanitaria">Tessera Sanitaria</SelectItem>
                    </SelectContent>
                  </Select>
                  {isTesseraSanitaria && <div className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3"><Label className="text-xs font-semibold text-amber-950">Scadenza tessera sanitaria</Label><Input type="date" value={tesseraScadenza} onChange={event => setTesseraScadenza(event.target.value)} className="h-9 bg-white" required /><p className="text-[11px] text-amber-800">La scadenza sarà mostrata nell’archivio con stato valida o scaduta.</p></div>}
                  <div className="text-[11px] text-purple-700 mt-1">
                    Il file verrà archiviato e la spunta per <strong>"{getCategoryLabel(selectedCategory)}"</strong> verrà impostata su Consegnato (✅).
                  </div>
                  {selectedCategory === 'ricevuta_censimento' && <div className="grid grid-cols-2 gap-2 pt-2"><div className="space-y-1"><Label>Quota pagata (€)</Label><Input type="number" min="0" step="0.01" value={censusReceiptAmount} onChange={event => setCensusReceiptAmount(event.target.value)} className="h-9 bg-white" /></div><div className="space-y-1"><Label>Metodo</Label><Select value={censusReceiptMethod} onValueChange={value => setCensusReceiptMethod((value || 'Bonifico') as 'Contanti' | 'Bonifico' | 'Carta')}><SelectTrigger className="h-9 bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Contanti">Contanti</SelectItem><SelectItem value="Bonifico">Bonifico</SelectItem><SelectItem value="Carta">Carta</SelectItem></SelectContent></Select></div></div>}
                </div>

                {/* SPECCHIETTO ESITO ANAGRAFICA E DATI RILEVATI DALL'IA */}
                {hasExtractedAnagrafica(scanResult.extracted) ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-2 text-emerald-950">
                    <div className="flex items-center justify-between font-bold text-xs">
                      <span className="flex items-center gap-1.5 text-emerald-800">
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        Dati Anagrafici Rilevati dall'IA:
                      </span>
                      <Badge className="bg-emerald-600 text-white text-[10px]">Trovati Dati</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-white p-2.5 rounded-lg border border-emerald-200/80">
                      {scanResult.extracted.codice_fiscale && <div><strong>Codice Fiscale:</strong> {scanResult.extracted.codice_fiscale}</div>}
                      {scanResult.extracted.data_nascita && <div><strong>Data Nascita:</strong> {scanResult.extracted.data_nascita}</div>}
                      {scanResult.extracted.pattuglia && <div><strong>Pattuglia:</strong> {scanResult.extracted.pattuglia}</div>}
                      {scanResult.extracted.genitore_1_nome && <div><strong>Genitore 1:</strong> {scanResult.extracted.genitore_1_nome} ({scanResult.extracted.genitore_1_telefono || ''})</div>}
                      {scanResult.extracted.genitore_2_nome && <div><strong>Genitore 2:</strong> {scanResult.extracted.genitore_2_nome} ({scanResult.extracted.genitore_2_telefono || ''})</div>}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Checkbox 
                        id="update_anag" 
                        checked={shouldUpdateAnagrafica} 
                        onCheckedChange={(v) => setShouldUpdateAnagrafica(!!v)}
                      />
                      <Label htmlFor="update_anag" className="text-xs text-emerald-900 font-medium cursor-pointer">
                        Aggiorna o completa i dati dell'anagrafica ragazzi con questi valori
                      </Label>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 flex items-center gap-2">
                    <Info className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Nessun dato anagrafico aggiuntivo presente nel documento. Verranno salvate la categoria ed il file in archivio.</span>
                  </div>
                )}

                {/* PULSANTE CONFERMA SALVATAGGIO */}
                <Button 
                  onClick={targetScoutForAi ? handleSaveDocForTargetScout : (scanResult.isNewScout ? handleConfirmNewScoutFromOcr : handleSaveDocForTargetScout)} 
                  size="sm" 
                  className="bg-agesci-blue hover:bg-agesci-blue-light text-white font-semibold text-xs gap-1.5 w-full py-2.5 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Salva Documento in "{getCategoryLabel(selectedCategory)}" ed Spunta Consegnato
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODALE ARCHIVIO DIGITALE FILE SALVATI */}
      <Dialog open={isArchivioModalOpen} onOpenChange={setIsArchivioModalOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-purple-900">
              <FolderArchive className="w-5 h-5 text-purple-600" />
              Archivio Digitale Documenti {targetRagazzoForArchivio ? `di ${targetRagazzoForArchivio.nome} ${targetRagazzoForArchivio.cognome}` : 'Reparto'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Visualizza e gestisci i file originali salvati in archivio.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2 text-xs">
            <LegacyDocuments
              files={targetRagazzoForArchivio ? legacyFiles.filter(file => file.ragazzo_id === targetRagazzoForArchivio.id) : legacyFiles}
              customDocs={targetRagazzoForArchivio ? legacyCustomDocs.filter(doc => doc.ragazzo_id === targetRagazzoForArchivio.id) : legacyCustomDocs}
              year={currentYear}
            />
            <div className="space-y-2">
              <h3 className="font-bold text-slate-800 text-xs">File Salvati in Archivio ({targetRagazzoForArchivio ? archivedFiles.filter(a => a.ragazzo_id === targetRagazzoForArchivio.id).length : archivedFiles.length}):</h3>

              {(targetRagazzoForArchivio ? archivedFiles.filter(a => a.ragazzo_id === targetRagazzoForArchivio.id) : archivedFiles).length === 0 ? (
                <div className="p-6 text-center text-slate-400 border border-dashed rounded-xl">
                  Nessun file salvato in archivio per questo ragazzo.
                </div>
              ) : (
                <div className="divide-y border border-slate-200 rounded-xl overflow-hidden bg-white">
                  {(targetRagazzoForArchivio ? archivedFiles.filter(a => a.ragazzo_id === targetRagazzoForArchivio.id) : archivedFiles).map(af => (
                    <div key={af.id} className="p-3 flex items-center justify-between hover:bg-slate-50">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <File className="w-4 h-4 text-purple-600 shrink-0" />
                          {af.titolo_documento}
                          <Badge variant="outline" className="text-[10px] bg-slate-50">{af.tipo_documento}</Badge>
                        </div>
                        {af.scadenza && <Badge variant="outline" className={`text-[10px] ${new Date(af.scadenza + 'T00:00:00').getTime() < new Date(new Date().toDateString()).getTime() ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>{new Date(af.scadenza + 'T00:00:00').getTime() < new Date(new Date().toDateString()).getTime() ? 'Scaduta' : 'Valida'} • {new Date(af.scadenza + 'T00:00:00').toLocaleDateString('it-IT')}</Badge>}
                        <div className="text-[11px] text-slate-500">
                          {af.ragazzo_nome} • {af.file_name} • {new Date(af.created_at).toLocaleDateString()} • {af.validita_tipo === 'forever' ? 'Per sempre' : af.validita_tipo === 'range' ? `Dal ${af.validita_dal || '?'} al ${af.validita_al || '?'}` : af.validita_tipo === 'annual' ? 'Anno scout' : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button 
                          size="sm" 
                          variant="outline"
                          onClick={() => {
                            window.open(af.file_url, '_blank', 'noopener,noreferrer')
                          }}
                          className="h-8 text-xs gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Apri File
                        </Button>
                        <a href={documentFileUrl(currentYear, af.id, true)} className="inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs"><Download className="h-3.5 w-3.5" /> Scarica</a>
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          onClick={() => handleDeleteArchivedFile(af.id)}
                          className="h-8 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODALE AGGIUNGI DOCUMENTO SPECIFICO SINGOLO RAGAZZO */}
      <Dialog open={isAddCustomDocOpen} onOpenChange={setIsAddCustomDocOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-agesci-blue flex items-center gap-2">
              <Plus className="w-4 h-4" /> Aggiungi Documento Specifico per {targetRagazzoForDoc?.nome} {targetRagazzoForDoc?.cognome}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Inserisci un documento unico o specifico richiesto a questo singolo ragazzo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label>Nome del Documento / Certificato</Label>
              <Input 
                value={newCustomDocTitolo}
                onChange={e => setNewCustomDocTitolo(e.target.value)}
                placeholder="es. Certificato Arrampicata / Delega"
                className="h-9"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsAddCustomDocOpen(false)}>Annulla</Button>
            <Button size="sm" onClick={handleAddCustomDocForScout} className="bg-agesci-blue hover:bg-agesci-blue-light text-white">
              Salva Documento Specifico
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE AZIONE SQUADRIGLIA / GRUPPO */}
      <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg text-agesci-blue">
              <Users className="w-5 h-5 text-agesci-blue" />
              Aggiornamento Documenti per Squadriglia
            </DialogTitle>
            <DialogDescription>
              Segna rapidamente uno specifico documento come consegnato o mancante per un'intera squadriglia o per tutti i ragazzi.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <Label>Seleziona Squadriglia / Pattuglia</Label>
              <Select value={bulkSquadriglia} onValueChange={(value) => setBulkSquadriglia(value ?? 'TUTTE')}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Seleziona squadriglia" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TUTTE">TUTTE LE SQUADRIGLIE</SelectItem>
                  {pattuglie.map(p => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Documento da Modificare</Label>
              <Select value={bulkField} onValueChange={(v: any) => setBulkField(v)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Seleziona documento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="foglio_privacy_firmato">Modulo Privacy AGESCI</SelectItem>
                  <SelectItem value="partecipazione_ci">Autorizzazione Campo Invernale</SelectItem>
                  <SelectItem value="scheda_medica_ci">Scheda Medica Campo Invernale</SelectItem>
                  <SelectItem value="partecipazione_ce">Autorizzazione Campo Estivo</SelectItem>
                  <SelectItem value="scheda_medica_ce">Scheda Medica Campo Estivo</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Stato da Impostare</Label>
              <Select value={bulkValue ? 'true' : 'false'} onValueChange={v => setBulkValue(v === 'true')}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Seleziona stato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">✅ Segna come CONSEGNATO / PAGATO</SelectItem>
                  <SelectItem value="false">❌ Segna come MANCANTE / NON PAGATO</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter className="mt-4">
            <Button variant="outline" size="sm" onClick={() => setIsBulkOpen(false)}>Annulla</Button>
            <Button size="sm" onClick={handleApplyBulk} disabled={isApplyingBulk} className="bg-agesci-blue hover:bg-agesci-blue-light text-white">
              {isApplyingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Applica a Squadriglia'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
