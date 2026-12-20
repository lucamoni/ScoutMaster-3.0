'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { RotateCcw, Trash2 } from 'lucide-react'

type TrashFile = {
  id: string
  anno_scout: string
  ragazzo_nome?: string
  titolo_documento?: string
  file_name?: string
  deleted_at: string
}

export default function DocumentTrashSettings() {
  const [files, setFiles] = useState<TrashFile[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/documenti-annuali?trash=1', { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Cestino non disponibile')
      setFiles(data.trashFiles || [])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossibile caricare il cestino')
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const restore = async (file: TrashFile) => {
    setBusy(file.id)
    try {
      const response = await fetch('/api/documenti-annuali', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', year: file.anno_scout, id: file.id })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Ripristino non riuscito')
      setFiles(previous => previous.filter(item => item.id !== file.id))
      toast.success('Documento ripristinato nell’archivio')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Ripristino non riuscito') }
    finally { setBusy(null) }
  }

  const empty = async () => {
    if (!files.length || !window.confirm('Svuotare definitivamente il cestino? I file non saranno più recuperabili.')) return
    setBusy('empty')
    try {
      const response = await fetch('/api/documenti-annuali', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'empty-trash' })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Svuotamento non riuscito')
      setFiles([])
      toast.success(`Cestino svuotato: ${data.deleted || 0} file eliminati definitivamente`)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Svuotamento non riuscito') }
    finally { setBusy(null) }
  }

  return <section className="rounded-xl border bg-white p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="text-lg font-semibold">Cestino documenti</h2><p className="text-sm text-muted-foreground">I file spostati qui restano recuperabili. Solo lo svuotamento li elimina definitivamente.</p></div>
      <Button variant="destructive" size="sm" disabled={!files.length || !!busy} onClick={() => void empty()}><Trash2 className="mr-2 h-4 w-4"/>Svuota cestino</Button>
    </div>
    {loading ? <p className="text-sm text-muted-foreground">Caricamento cestino…</p> : files.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Il cestino è vuoto.</p> :
      <div className="divide-y">{files.map(file => <div key={file.anno_scout + ':' + file.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0"><p className="font-medium break-words">{file.titolo_documento || file.file_name || 'Documento'}</p><p className="text-xs text-muted-foreground">{file.ragazzo_nome || 'Ragazzo'} · Anno scout {file.anno_scout} · Eliminato il {new Date(file.deleted_at).toLocaleDateString('it-IT')}</p></div>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void restore(file)}><RotateCcw className="mr-2 h-4 w-4"/>Ripristina</Button>
      </div>)}</div>}
    {!loading && <Button variant="ghost" size="sm" onClick={() => void load()} disabled={!!busy}>Aggiorna elenco</Button>}
  </section>
}
