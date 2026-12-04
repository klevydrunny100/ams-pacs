/**
 * Orthanc DICOMweb client for AMS PACS viewer.
 *
 * Pipeline: Orthanc → QIDO-RS / WADO-RS / STOW-RS → dicom-parser → canvas Viewport.
 * Browser calls go through a gateway/proxy when possible so Orthanc admin
 * credentials are never shipped to the client.
 */

export interface OrthancStudyHit {
  studyInstanceUid: string
  patientName: string
  patientId: string
  studyDate: string
  studyDescription: string
  modality: string
  accessionNumber: string
}

export interface OrthancSeriesHit {
  seriesInstanceUid: string
  seriesNumber: string
  seriesDescription: string
  modality: string
  instances: number
}

export interface StowResult {
  ok: boolean
  status: number
  detail: string
}

const STORAGE_KEY = 'ams.orthanc.dicomwebBase'
const FETCH_CONCURRENCY = 4

type QidoValue = string | number | { Alphabetic?: string }
type QidoTag = { Value?: QidoValue[]; vr?: string }
type QidoRow = Record<string, QidoTag>

/** Sensible DICOMweb roots for AMS ↔ Orthanc. */
export const DICOMWEB_PRESETS = [
  {
    id: 'local',
    url: 'http://127.0.0.1:8042/dicom-web',
    labelPt: 'Orthanc local (:8042)',
    labelEn: 'Local Orthanc (:8042)',
  },
  {
    id: 'proxy',
    url: '/orthanc/dicom-web',
    labelPt: 'Proxy Vite (dev)',
    labelEn: 'Vite proxy (dev)',
  },
  {
    id: 'same',
    url: '/dicom-web',
    labelPt: 'Mesmo servidor (/ams)',
    labelEn: 'Same host (/ams)',
  },
] as const

export function getDicomwebBase(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)?.trim()
    if (saved) return saved.replace(/\/$/, '')
  } catch {
    /* ignore */
  }
  const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_DICOMWEB_BASE
  if (env?.trim()) return env.trim().replace(/\/$/, '')

  const isDev = Boolean(
    (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV,
  )
  if (isDev) return '/orthanc/dicom-web'

  try {
    const { hostname, port, protocol } = window.location
    // Viewer served by Orthanc ServeFolders (/ams) → same-origin DICOMweb
    if ((hostname === '127.0.0.1' || hostname === 'localhost') && port === '8042') {
      return '/dicom-web'
    }
    // Local static preview / other local ports → talk to Orthanc directly
    if (hostname === '127.0.0.1' || hostname === 'localhost') {
      return `${protocol}//127.0.0.1:8042/dicom-web`
    }
    // GitHub Pages / remote host: prefer local Orthanc on the same PC
    if (hostname.includes('github.io')) {
      return 'http://127.0.0.1:8042/dicom-web'
    }
  } catch {
    /* ignore */
  }
  return '/dicom-web'
}

export function setDicomwebBase(url: string) {
  const clean = url.trim().replace(/\/$/, '')
  localStorage.setItem(STORAGE_KEY, clean)
  return clean
}

function authHeaders(): HeadersInit {
  const token = (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_AMS_GATEWAY_TOKEN
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function resolveUrl(path: string, base = getDicomwebBase()) {
  const p = path.startsWith('/') ? path : `/${path}`
  if (base.startsWith('http://') || base.startsWith('https://')) {
    return `${base}${p}`
  }
  return new URL(`${base}${p}`, window.location.origin).toString()
}

async function qido(path: string, params?: Record<string, string>) {
  const url = new URL(resolveUrl(path))
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v) url.searchParams.set(k, v)
    }
  }
  const res = await fetch(url.toString(), {
    headers: {
      Accept: 'application/dicom+json',
      ...authHeaders(),
    },
  })
  if (!res.ok) {
    throw new Error(`DICOMweb ${res.status}: ${res.statusText}`)
  }
  return (await res.json()) as QidoRow[]
}

function coerceQidoValue(v: QidoValue | undefined): string {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  if (typeof v === 'object' && 'Alphabetic' in v) {
    return String(v.Alphabetic ?? '')
  }
  return String(v)
}

function tag(obj: QidoRow, tagId: string): string {
  return coerceQidoValue(obj[tagId]?.Value?.[0])
}

function indexOfBytes(haystack: Uint8Array, needle: number[], from = 0) {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer
    }
    return i
  }
  return -1
}

function isRawDicom(bytes: Uint8Array) {
  return (
    bytes.length >= 132 &&
    bytes[128] === 0x44 &&
    bytes[129] === 0x49 &&
    bytes[130] === 0x43 &&
    bytes[131] === 0x4d
  )
}

/**
 * Orthanc WADO-RS returns multipart/related; type=application/dicom.
 * A bare Accept: application/dicom yields HTTP 400 on this plugin.
 */
export function unwrapWadoRsInstance(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer)
  if (isRawDicom(bytes)) return buffer
  if (bytes.length < 4) throw new Error('WADO-RS resposta vazia')

  // Multipart starts with "--"
  if (bytes[0] !== 0x2d || bytes[1] !== 0x2d) {
    // Some gateways may already unwrap; accept unknown binary if large enough.
    if (bytes.length > 256) return buffer
    throw new Error('WADO-RS: formato de instância não reconhecido')
  }

  const headerEnd = indexOfBytes(bytes, [0x0d, 0x0a, 0x0d, 0x0a], 0)
  if (headerEnd < 0) throw new Error('WADO-RS multipart sem cabeçalho')
  const start = headerEnd + 4
  const endMarker = indexOfBytes(bytes, [0x0d, 0x0a, 0x2d, 0x2d], start)
  const end = endMarker >= 0 ? endMarker : bytes.length
  if (end <= start) throw new Error('WADO-RS multipart sem corpo DICOM')
  return buffer.slice(start, end)
}

export async function probeOrthanc(base?: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const url = resolveUrl('/studies?limit=1', base || getDicomwebBase())
    const res = await fetch(url, {
      headers: { Accept: 'application/dicom+json', ...authHeaders() },
    })
    if (res.ok) return { ok: true, detail: 'Orthanc DICOMweb acessível (QIDO-RS OK)' }
    return { ok: false, detail: `HTTP ${res.status} — verifique URL/proxy/CORS e o plugin DicomWeb` }
  } catch (e) {
    return {
      ok: false,
      detail:
        e instanceof Error
          ? `${e.message} — configure o proxy /orthanc ou a URL DICOMweb`
          : 'Orthanc inacessível',
    }
  }
}

export interface OrthancNodeInfo {
  name: string
  aet: string
  dicomPort: number
  /** IP ou nome que a máquina de exame deve usar. Vazio se o viewer foi aberto em 127.0.0.1. */
  hostForMachines: string
  localhostOnly: boolean
}

function originFromDicomweb(base: string): string {
  if (base.startsWith('http://') || base.startsWith('https://')) {
    return new URL(base).origin
  }
  return window.location.origin
}

/** Orthanc /system — AE Title e porta DICOM para configurar nas máquinas. */
export async function getOrthancNodeInfo(dicomwebBase?: string): Promise<OrthancNodeInfo | null> {
  try {
    const origin = originFromDicomweb(dicomwebBase || getDicomwebBase())
    const res = await fetch(`${origin}/system`, { headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    const data = (await res.json()) as { Name?: string; DicomAet?: string; DicomPort?: number }
    const host = window.location.hostname
    const localhostOnly = host === '127.0.0.1' || host === 'localhost' || host === '::1'
    return {
      name: data.Name || 'Orthanc',
      aet: data.DicomAet || 'AMSORTHANC',
      dicomPort: Number(data.DicomPort || 4242),
      hostForMachines: localhostOnly ? '' : host,
      localhostOnly,
    }
  } catch {
    return null
  }
}

export async function searchStudies(query: {
  patientName?: string
  patientId?: string
  studyDate?: string
  modality?: string
  accessionNumber?: string
  limit?: number
} = {}): Promise<OrthancStudyHit[]> {
  const params: Record<string, string> = {
    includefield: 'all',
    limit: String(query.limit ?? 80),
  }
  if (query.patientName) params.PatientName = `*${query.patientName}*`
  if (query.patientId) params.PatientID = `*${query.patientId}*`
  if (query.studyDate) params.StudyDate = query.studyDate
  if (query.modality) params.ModalitiesInStudy = query.modality
  if (query.accessionNumber) params.AccessionNumber = query.accessionNumber
  const rows = await qido('/studies', params)
  return rows.map((r) => ({
    studyInstanceUid: tag(r, '0020000D'),
    patientName: tag(r, '00100010'),
    patientId: tag(r, '00100020'),
    studyDate: tag(r, '00080020'),
    studyDescription: tag(r, '00081030'),
    modality: tag(r, '00080061') || tag(r, '00080060'),
    accessionNumber: tag(r, '00080050'),
  }))
}

/** Orthanc REST id (not the DICOM UID) → Study/Series Instance UIDs. */
export async function resolveOrthancLink(opts: {
  orthancId?: string
  orthancSeriesId?: string
}): Promise<{ studyUid: string; seriesUid: string }> {
  const origin = window.location.origin.replace(/\/$/, '')
  const get = async (path: string) => {
    const res = await fetch(`${origin}${path}`)
    if (!res.ok) throw new Error(`Orthanc ${res.status} ${path}`)
    return res.json() as Promise<{
      ParentStudy?: string
      MainDicomTags?: Record<string, string>
    }>
  }
  if (opts.orthancSeriesId) {
    const series = await get(`/series/${opts.orthancSeriesId}`)
    const study = await get(`/studies/${series.ParentStudy}`)
    return {
      studyUid: study.MainDicomTags?.StudyInstanceUID || '',
      seriesUid: series.MainDicomTags?.SeriesInstanceUID || '',
    }
  }
  const study = await get(`/studies/${opts.orthancId}`)
  const list = (await (await fetch(`${origin}/studies/${opts.orthancId}/series`)).json()) as Array<
    string | { ID?: string }
  >
  const first = list?.[0]
  const seriesId = typeof first === 'string' ? first : first?.ID
  let seriesUid = ''
  if (seriesId) {
    const series = await get(`/series/${seriesId}`)
    seriesUid = series.MainDicomTags?.SeriesInstanceUID || ''
  }
  return {
    studyUid: study.MainDicomTags?.StudyInstanceUID || '',
    seriesUid,
  }
}

export async function listSeries(studyInstanceUid: string): Promise<OrthancSeriesHit[]> {
  const rows = await qido(`/studies/${encodeURIComponent(studyInstanceUid)}/series`, {
    includefield: 'all',
  })
  return rows.map((r) => ({
    seriesInstanceUid: tag(r, '0020000E'),
    seriesNumber: tag(r, '00200011'),
    seriesDescription: tag(r, '0008103E'),
    modality: tag(r, '00080060'),
    instances: Number(tag(r, '00201209') || '0'),
  }))
}

export async function listInstanceUrls(
  studyUid: string,
  seriesUid: string,
): Promise<string[]> {
  const base = getDicomwebBase()
  const metaUrl = resolveUrl(
    `/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/metadata`,
    base,
  )
  const res = await fetch(metaUrl, {
    headers: { Accept: 'application/dicom+json', ...authHeaders() },
  })
  if (!res.ok) throw new Error(`WADO-RS metadata ${res.status}`)
  const meta = (await res.json()) as QidoRow[]
  return meta.map((m) => {
    const sop = tag(m, '00080018')
    return resolveUrl(
      `/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/instances/${encodeURIComponent(sop)}`,
      base,
    )
  })
}

export async function fetchInstanceArrayBuffer(wadoUrl: string): Promise<ArrayBuffer> {
  // Orthanc DicomWeb requires multipart/related for instance retrieval.
  const res = await fetch(wadoUrl, {
    headers: {
      Accept: 'multipart/related; type="application/dicom"',
      ...authHeaders(),
    },
  })
  if (!res.ok) {
    let extra = ''
    try {
      extra = (await res.text()).slice(0, 180)
    } catch {
      /* ignore */
    }
    throw new Error(`WADO-RS instance ${res.status}${extra ? `: ${extra}` : ''}`)
  }
  const buf = await res.arrayBuffer()
  return unwrapWadoRsInstance(buf)
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await worker(items[i], i)
    }
  })
  await Promise.all(runners)
  return out
}

/** Download all instances of a series as named DICOM buffers. */
export async function fetchSeriesDicoms(
  studyUid: string,
  seriesUid: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ name: string; data: ArrayBuffer }[]> {
  const urls = await listInstanceUrls(studyUid, seriesUid)
  if (!urls.length) throw new Error('Série sem instâncias')
  let done = 0
  const out = await mapPool(urls, FETCH_CONCURRENCY, async (url, i) => {
    const data = await fetchInstanceArrayBuffer(url)
    done += 1
    onProgress?.(done, urls.length)
    return { name: `orthanc-${seriesUid}-${i + 1}.dcm`, data }
  })
  return out
}

/**
 * STOW-RS: upload DICOM instances to Orthanc via DICOMweb.
 * Prefer this over posting Orthanc admin credentials from the browser.
 */
export async function stowInstances(
  files: ArrayBuffer[] | Blob[] | File[],
  onProgress?: (done: number, total: number) => void,
): Promise<StowResult> {
  if (!files.length) return { ok: false, status: 0, detail: 'Nenhum ficheiro DICOM' }

  const boundary = `ams-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  const chunks: BlobPart[] = []
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const buf =
      file instanceof ArrayBuffer
        ? file
        : await (file as Blob).arrayBuffer()
    chunks.push(
      `--${boundary}\r\nContent-Type: application/dicom\r\nContent-Location: orthanc-upload-${i + 1}.dcm\r\n\r\n`,
    )
    chunks.push(buf)
    chunks.push('\r\n')
    onProgress?.(i + 1, files.length)
  }
  chunks.push(`--${boundary}--\r\n`)

  const res = await fetch(resolveUrl('/studies'), {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; type="application/dicom"; boundary="${boundary}"`,
      Accept: 'application/dicom+json',
      ...authHeaders(),
    },
    body: new Blob(chunks),
  })

  if (res.ok || res.status === 409) {
    return {
      ok: true,
      status: res.status,
      detail: res.status === 409 ? 'STOW-RS: instâncias já existiam' : 'STOW-RS: upload concluído',
    }
  }

  let detail = `STOW-RS HTTP ${res.status}`
  try {
    const text = (await res.text()).slice(0, 240)
    if (text) detail += ` — ${text}`
  } catch {
    /* ignore */
  }
  return { ok: false, status: res.status, detail }
}
