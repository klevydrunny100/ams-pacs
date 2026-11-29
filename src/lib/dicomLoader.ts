import { parseDicom } from 'dicom-parser'
import type { DicomFrame, Modality, Series, Study } from './types'

function tagString(ds: ReturnType<typeof parseDicom>, tag: string, fallback = '') {
  return ds.string(tag)?.trim() || fallback
}

function decodePixels(ds: ReturnType<typeof parseDicom>, rows: number, cols: number): {
  pixels: Float32Array
  bitsAllocated: number
  pixelRepresentation: number
  slope: number
  intercept: number
  min: number
  max: number
} {
  const bitsAllocated = ds.uint16('x00280100') ?? 16
  const pixelRepresentation = ds.uint16('x00280103') ?? 0
  const slope = ds.floatString('x00281053') ?? 1
  const intercept = ds.floatString('x00281052') ?? 0
  const element = ds.elements.x7fe00010
  if (!element) {
    throw new Error('Pixel Data (7FE0,0010) não encontrado')
  }

  const count = rows * cols
  const pixels = new Float32Array(count)
  const ba = ds.byteArray
  const offset = element.dataOffset
  let min = Infinity
  let max = -Infinity

  if (bitsAllocated === 8) {
    for (let i = 0; i < count; i++) {
      const raw = ba[offset + i]
      const v = raw * slope + intercept
      pixels[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  } else {
    const view = new DataView(ba.buffer, ba.byteOffset + offset, count * 2)
    for (let i = 0; i < count; i++) {
      const raw =
        pixelRepresentation === 1
          ? view.getInt16(i * 2, true)
          : view.getUint16(i * 2, true)
      const v = raw * slope + intercept
      pixels[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  }

  return { pixels, bitsAllocated, pixelRepresentation, slope, intercept, min, max }
}

function parseWindow(ds: ReturnType<typeof parseDicom>, fallbackCenter: number, fallbackWidth: number) {
  const wcRaw = tagString(ds, 'x00281050')
  const wwRaw = tagString(ds, 'x00281051')
  const center = wcRaw ? Number(wcRaw.split('\\')[0]) : fallbackCenter
  const width = wwRaw ? Number(wwRaw.split('\\')[0]) : fallbackWidth
  return {
    center: Number.isFinite(center) ? center : fallbackCenter,
    width: Number.isFinite(width) ? width : fallbackWidth,
  }
}

function parseSpacing(ds: ReturnType<typeof parseDicom>): [number, number] {
  const ps = tagString(ds, 'x00280030')
  if (ps) {
    const parts = ps.split('\\').map(Number)
    if (parts.length >= 2 && parts.every((n) => Number.isFinite(n) && n > 0)) {
      return [parts[0], parts[1]]
    }
  }
  const imager = ds.floatString('x00181164')
  if (imager && imager > 0) return [imager, imager]
  return [1, 1]
}

export async function loadDicomFiles(files: File[]): Promise<Study[]> {
  const framesByStudy = new Map<
    string,
    {
      study: Omit<Study, 'series'>
      seriesMap: Map<string, Series>
    }
  >()

  for (const file of files) {
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      const ds = parseDicom(buf)
      const rows = ds.uint16('x00280010')
      const cols = ds.uint16('x00280011')
      if (!rows || !cols) continue

      const decoded = decodePixels(ds, rows, cols)
      const wl = parseWindow(
        ds,
        (decoded.min + decoded.max) / 2,
        Math.max(1, decoded.max - decoded.min),
      )

      const frame: DicomFrame = {
        id: `${file.name}-${crypto.randomUUID()}`,
        rows,
        columns: cols,
        bitsAllocated: decoded.bitsAllocated,
        pixelRepresentation: decoded.pixelRepresentation,
        slope: decoded.slope,
        intercept: decoded.intercept,
        pixelSpacing: parseSpacing(ds),
        windowCenter: wl.center,
        windowWidth: wl.width,
        pixels: decoded.pixels,
        min: decoded.min,
        max: decoded.max,
      }

      const studyUid = tagString(ds, 'x0020000d', `local-${file.name}`)
      const seriesUid = tagString(ds, 'x0020000e', `series-${file.name}`)
      const modality = (tagString(ds, 'x00080060', 'OT') as Modality) || 'OT'

      if (!framesByStudy.has(studyUid)) {
        framesByStudy.set(studyUid, {
          study: {
            id: studyUid,
            patientName: tagString(ds, 'x00100010', 'DESCONHECIDO'),
            patientId: tagString(ds, 'x00100020', '—'),
            patientSex: (tagString(ds, 'x00100040', 'O') as 'M' | 'F' | 'O') || 'O',
            patientAge: tagString(ds, 'x00101010', ''),
            studyDate: tagString(ds, 'x00080020', ''),
            studyTime: tagString(ds, 'x00080030', ''),
            studyDescription: tagString(ds, 'x00081030', file.name),
            accessionNumber: tagString(ds, 'x00080050', ''),
            modality,
            referringPhysician: tagString(ds, 'x00080090', ''),
            institution: tagString(ds, 'x00080080', 'Importação local'),
            source: 'local',
          },
          seriesMap: new Map(),
        })
      }

      const entry = framesByStudy.get(studyUid)!
      if (!entry.seriesMap.has(seriesUid)) {
        entry.seriesMap.set(seriesUid, {
          id: seriesUid,
          seriesNumber: ds.intString('x00200011') ?? entry.seriesMap.size + 1,
          seriesDescription: tagString(ds, 'x0008103e', `Série ${entry.seriesMap.size + 1}`),
          modality,
          frames: [],
        })
      }
      entry.seriesMap.get(seriesUid)!.frames.push(frame)
    } catch (err) {
      console.warn('Falha ao ler DICOM', file.name, err)
    }
  }

  const studies: Study[] = []
  for (const { study, seriesMap } of framesByStudy.values()) {
    const series = [...seriesMap.values()]
      .map((s) => ({
        ...s,
        frames: [...s.frames].sort((a, b) => a.id.localeCompare(b.id)),
      }))
      .sort((a, b) => a.seriesNumber - b.seriesNumber)
    if (series.length === 0) continue
    studies.push({
      ...study,
      modality: series[0].modality,
      series,
    })
  }
  return studies
}
