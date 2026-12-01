/**
 * Orthanc DICOMweb client for AMS PACS.
 * Browser calls go through the Vite/nginx proxy (`/orthanc`) so Orthanc
 * admin credentials never ship to the client.
 */

export interface OrthancStudySummary {
  studyInstanceUid: string
  patientName: string
  patientId: string
  studyDate: string
  studyDescription: string
  modality: string
}

export interface OrthancSeriesSummary {
  seriesInstanceUid: string
  seriesNumber: string
  seriesDescription: string
  modality: string
  instances: number
}

export interface OrthancConfig {
  /** Proxied base, e.g. `/orthanc/dicom-web` */
  dicomwebBase: string
}

const DEFAULT_CONFIG: OrthancConfig = {
  dicomwebBase:
    (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_DICOMWEB_BASE ||
    '/orthanc/dicom-web',
}

function authHeaders(): HeadersInit {
  // Optional gateway token injected at deploy time — never Orthanc admin password
  const token = (import.meta as ImportMeta & { env?: Record<string, string> }).env
    ?.VITE_AMS_GATEWAY_TOKEN
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function qido(path: string, params?: Record<string, string>) {
  const base = DEFAULT_CONFIG.dicomwebBase.replace(/\/$/, '')
  const url = new URL(
    `${base}${path.startsWith('/') ? path : `/${path}`}`,
    window.location.origin,
  )
  if (params) {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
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
  return (await res.json()) as Array<Record<string, { Value?: string[] }>>
}

function tag(obj: Record<string, { Value?: string[] }>, tagId: string) {
  return obj[tagId]?.Value?.[0] || ''
}

export async function searchStudies(query: {
  patientName?: string
  patientId?: string
  studyDate?: string
} = {}): Promise<OrthancStudySummary[]> {
  const params: Record<string, string> = { includefield: 'all', limit: '50' }
  if (query.patientName) params.PatientName = query.patientName
  if (query.patientId) params.PatientID = query.patientId
  if (query.studyDate) params.StudyDate = query.studyDate
  const rows = await qido('/studies', params)
  return rows.map((r) => ({
    studyInstanceUid: tag(r, '0020000D'),
    patientName: tag(r, '00100010'),
    patientId: tag(r, '00100020'),
    studyDate: tag(r, '00080020'),
    studyDescription: tag(r, '00081030'),
    modality: tag(r, '00080061') || tag(r, '00080060'),
  }))
}

export async function listSeries(studyInstanceUid: string): Promise<OrthancSeriesSummary[]> {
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

/** WADO-RS instance URLs for a series (metadata listing). */
export async function listInstanceUrls(
  studyUid: string,
  seriesUid: string,
): Promise<string[]> {
  const base = DEFAULT_CONFIG.dicomwebBase.replace(/\/$/, '')
  const metaUrl = `${base}/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/metadata`
  const res = await fetch(metaUrl, {
    headers: { Accept: 'application/dicom+json', ...authHeaders() },
  })
  if (!res.ok) throw new Error(`WADO-RS metadata ${res.status}`)
  const meta = (await res.json()) as Array<Record<string, { Value?: string[] }>>
  return meta.map((m) => {
    const sop = tag(m, '00080018')
    return `${base}/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/instances/${encodeURIComponent(sop)}`
  })
}

export async function fetchInstanceArrayBuffer(wadoUrl: string): Promise<ArrayBuffer> {
  const res = await fetch(wadoUrl, {
    headers: { Accept: 'application/dicom', ...authHeaders() },
  })
  if (!res.ok) throw new Error(`WADO-RS instance ${res.status}`)
  return res.arrayBuffer()
}

export async function probeOrthanc(): Promise<{ ok: boolean; detail: string }> {
  try {
    const base = DEFAULT_CONFIG.dicomwebBase.replace(/\/$/, '')
    const res = await fetch(`${base}/studies?limit=1`, {
      headers: { Accept: 'application/dicom+json', ...authHeaders() },
    })
    if (res.ok) return { ok: true, detail: 'DICOMweb Orthanc acessível via proxy' }
    return { ok: false, detail: `HTTP ${res.status} — configure o proxy /orthanc` }
  } catch (e) {
    return {
      ok: false,
      detail:
        e instanceof Error
          ? `${e.message} — Orthanc não está ligado neste ambiente (esperado em demo estática)`
          : 'Orthanc inacessível',
    }
  }
}
