export type ReceiptOcrResult = {
  provider: 'paddleocr-browser'
  importo: number | null
  data: string | null
  fornitore: string | null
  voce_spesa: string | null
  confidence: number
  raw_text: string
}

type PaddleModule = typeof import('@paddleocr/paddleocr-js')
type PaddleEngine = Awaited<ReturnType<PaddleModule['PaddleOCR']['create']>>

let enginePromise: Promise<PaddleEngine> | null = null

const getEngine = () => {
  if (!enginePromise) {
    enginePromise = import('@paddleocr/paddleocr-js').then(({ PaddleOCR }) => {
      return PaddleOCR.create({
        textDetectionModelName: 'PP-OCRv6_tiny_det',
        textRecognitionModelName: 'PP-OCRv6_tiny_rec',
        ortOptions: { backend: 'wasm', numThreads: 1 },
      })
    }).catch(error => {
      enginePromise = null
      throw error
    })
  }
  return enginePromise
}

export function receiptOcrDimensions(width: number, height: number, maxDimension = 1600) {
  const safeWidth = Math.max(1, Math.floor(width))
  const safeHeight = Math.max(1, Math.floor(height))
  const scale = Math.min(1, maxDimension / Math.max(safeWidth, safeHeight))
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  }
}

export async function imageForRecognition(file: Blob, maxDimension = 1600): Promise<Blob> {
  let bitmap: ImageBitmap | HTMLImageElement
  let objectUrl: string | null = null
  let canvas: HTMLCanvasElement | null = null
  try {
    if (typeof createImageBitmap === 'function') bitmap = await createImageBitmap(file)
    else throw new Error('ImageBitmap non disponibile')
  } catch {
    objectUrl = URL.createObjectURL(file)
    try {
      bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('Immagine non leggibile'))
        image.src = objectUrl!
      })
    } catch {
      URL.revokeObjectURL(objectUrl)
      throw new Error('Impossibile aprire la foto. Prova a scattarla di nuovo.')
    }
  }
  try {
    const width = 'naturalWidth' in bitmap ? bitmap.naturalWidth : bitmap.width
    const height = 'naturalHeight' in bitmap ? bitmap.naturalHeight : bitmap.height
    const dimensions = receiptOcrDimensions(width, height, maxDimension)
    canvas = document.createElement('canvas')
    canvas.width = dimensions.width
    canvas.height = dimensions.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossibile preparare la foto')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => canvas!.toBlob(blob => blob ? resolve(blob) : reject(new Error('Impossibile preparare la foto')), 'image/jpeg', 0.78))
  } finally {
    if ('close' in bitmap) bitmap.close()
    else bitmap.src = ''
    if (canvas) { canvas.width = 0; canvas.height = 0 }
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}

const parseItalianAmount = (raw: string) => {
  const compact = raw.replace(/\s/g, '')
  if (compact.includes(',')) return Number(compact.replace(/\./g, '').replace(',', '.'))
  return Number(compact)
}

const extractAmount = (lines: string[]) => {
  const amountPattern = /(?<!\d)(\d{1,3}(?:\.\d{3})*,\d{2}|\d{1,6}[.,]\d{2})(?!\d)/g
  const totalWords = ['totale', 'total', 'importo', 'da pagare', 'pagato']
  const excludedWords = ['subtotale', 'iva', 'imponibile', 'resto', 'sconto']
  const candidates: Array<{ priority: number; line: number; value: number }> = []

  lines.forEach((text, line) => {
    const normalized = text.toLowerCase()
    if (excludedWords.some(word => normalized.includes(word))) return
    const priority = totalWords.some(word => normalized.includes(word)) ? 2 : 1
    for (const match of text.matchAll(amountPattern)) {
      const value = parseItalianAmount(match[1])
      if (Number.isFinite(value) && value > 0 && value < 100000) {
        candidates.push({ priority, line, value })
      }
    }
  })

  candidates.sort((a, b) => a.priority - b.priority || a.line - b.line || a.value - b.value)
  return candidates.at(-1)?.value ?? null
}

const extractDate = (lines: string[]) => {
  for (const text of lines) {
    const italian = text.match(/(?<!\d)(\d{2})[./-](\d{2})[./-](\d{2,4})(?!\d)/)
    const iso = text.match(/(?<!\d)(\d{4})[./-](\d{2})[./-](\d{2})(?!\d)/)
    const parts = italian
      ? [Number(italian[3]) < 100 ? 2000 + Number(italian[3]) : Number(italian[3]), Number(italian[2]), Number(italian[1])]
      : iso
        ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
        : null
    if (!parts) continue

    const [year, month, day] = parts
    const value = new Date(Date.UTC(year, month - 1, day))
    const valid = value.getUTCFullYear() === year && value.getUTCMonth() === month - 1 && value.getUTCDate() === day
    if (valid && year >= 2000 && value.getTime() <= Date.now()) {
      return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`
    }
  }
  return null
}

const extractSupplier = (lines: string[]) => {
  const ignored = ['scontrino', 'documento commerciale', 'partita iva', 'p.iva', 'codice fiscale', 'totale']
  return lines.slice(0, 10).find(text => {
    const normalized = text.trim().toLowerCase()
    return text.trim().length >= 3 && /[a-zà-ÿ]/i.test(text) && !ignored.some(word => normalized.includes(word))
  })?.trim().slice(0, 120) ?? null
}

const chooseCategory = (lines: string[], categories: string[]) => {
  if (categories.length === 0) return null
  const text = lines.join(' ').toLowerCase()
  const find = (documentWords: string[], categoryWords: string[]) => {
    if (!documentWords.some(word => text.includes(word))) return null
    return categories.find(category => categoryWords.some(word => category.toLowerCase().includes(word))) ?? null
  }
  return find(
    ['aliment', 'supermerc', 'market', 'coop', 'conad', 'esselunga', 'pane', 'frutta'],
    ['kambu', 'aliment', 'vitto', 'cibo'],
  ) ?? find(
    ['ferrament', 'brico', 'leroy', 'legno', 'vite', 'utensil', 'attrezz'],
    ['materiale', 'attrezz', 'ferrament'],
  ) ?? categories.find(category => category.toLowerCase() === 'altro') ?? categories[0]
}

export async function scanReceiptLocally(
  file: Blob,
  categories: string[],
  onImagePrepared?: (image: Blob) => void,
  maxDimension = 1600,
): Promise<ReceiptOcrResult> {
  // Prepare a small OCR copy before loading the model runtime. On iOS PWAs,
  // initializing WASM/OpenCV while a full-resolution photo is decoded can
  // create a short-lived memory spike and terminate the standalone web app.
  const image = await imageForRecognition(file, maxDimension)
  onImagePrepared?.(image)
  const engine = await getEngine()
  try {
    const [result] = await engine.predict(image, { textRecScoreThresh: 0.35 })
    const items = result?.items ?? []
    const lines = items.map(item => item.text.trim()).filter(Boolean)
    if (lines.length === 0) throw new Error('Nessun testo riconosciuto')

    const confidence = items.length > 0
      ? items.reduce((sum, item) => sum + item.score, 0) / items.length
      : 0

    return {
      provider: 'paddleocr-browser',
      importo: extractAmount(lines),
      data: extractDate(lines),
      fornitore: extractSupplier(lines),
      voce_spesa: chooseCategory(lines, categories),
      confidence: Number(confidence.toFixed(4)),
      raw_text: lines.join('\n').slice(0, 12000),
    }
  } finally {
    // Release OpenCV/ONNX sessions after each receipt. Keeping the runtime alive
    // while uploading the full-resolution photo can exceed iOS PWA memory limits.
    try {
      await engine.dispose()
    } catch (error) {
      console.warn('Rilascio memoria OCR non completato:', error)
    } finally {
      enginePromise = null
    }
  }
}
