/**
 * Orthanc DICOMweb client for AMS PACS viewer.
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

const STORAGE_KEY = 'ams.orthanc.dicomwebBase'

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
  // Dev (Vite proxy) vs production served under Orthanc (/ams → /dicom-web)
  const isDev = Boolean(
    (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV,
  )
  return (isDev ? '/orthanc/dicom-web' : '/dicom-web').replace(/\/$/, '')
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
  return (await res.json()) as Array<Record<string, { Value?: string[] | number[] }>>
}

function tag(
  obj: Record<string, { Value?: string[] | number[] }>,
  tagId: string,
): string {
  const v = obj[tagId]?.Value?.[0]
  return v == null ? '' : String(v)
}

export async function probeOrthanc(base?: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const url = resolveUrl('/studies?limit=1', base || getDicomwebBase())
    const res = await fetch(url, {
      headers: { Accept: 'application/dicom+json', ...authHeaders() },
    })
    if (res.ok) return { ok: true, detail: 'Orthanc DICOMweb acessível' }
    return { ok: false, detail: `HTTP ${res.status} — verifique URL/proxy/CORS` }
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

export async function searchStudies(query: {
  patientName?: string
  patientId?: string
  studyDate?: string
  modality?: string
  limit?: number
} = {}): Promise<OrthancStudyHit[]> {
  const params: Record<string, string> = {
    includefield: 'all',
    limit: String(query.limit ?? 40),
  }
  if (query.patientName) params.PatientName = query.patientName
  if (query.patientId) params.PatientID = query.patientId
  if (query.studyDate) params.StudyDate = query.studyDate
  if (query.modality) params.ModalitiesInStudy = query.modality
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
  const meta = (await res.json()) as Array<Record<string, { Value?: string[] | number[] }>>
  return meta.map((m) => {
    const sop = tag(m, '00080018')
    return resolveUrl(
      `/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/instances/${encodeURIComponent(sop)}`,
      base,
    )
  })
}

export async function fetchInstanceArrayBuffer(wadoUrl: string): Promise<ArrayBuffer> {
  const res = await fetch(wadoUrl, {
    headers: { Accept: 'application/dicom', ...authHeaders() },
  })
  if (!res.ok) throw new Error(`WADO-RS instance ${res.status}`)
  return res.arrayBuffer()
}

/** Download all instances of a series as named DICOM buffers. */
export async function fetchSeriesDicoms(
  studyUid: string,
  seriesUid: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ name: string; data: ArrayBuffer }[]> {
  const urls = await listInstanceUrls(studyUid, seriesUid)
  if (!urls.length) throw new Error('Série sem instâncias')
  const out: { name: string; data: ArrayBuffer }[] = []
  for (let i = 0; i < urls.length; i++) {
    const data = await fetchInstanceArrayBuffer(urls[i])
    out.push({ name: `orthanc-${seriesUid}-${i + 1}.dcm`, data })
    onProgress?.(i + 1, urls.length)
  }
  return out
}
