import { parseDicom } from 'dicom-parser'
import { Decoder as JpegLosslessDecoder } from 'jpeg-lossless-decoder-js'
import type { DicomFrame, Modality, Series, Study } from './types'

type DicomDataSet = ReturnType<typeof parseDicom>
type DicomFragment = { offset: number; length: number; position?: number }
type DicomElement = DicomDataSet['elements'][string] & {
  encapsulatedPixelData?: boolean
  basicOffsetTable?: number[]
  fragments?: DicomFragment[]
}

const TS = {
  implicitLE: '1.2.840.10008.1.2',
  explicitLE: '1.2.840.10008.1.2.1',
  explicitBE: '1.2.840.10008.1.2.2',
  jpegBaseline: '1.2.840.10008.1.2.4.50',
  jpegExtended: '1.2.840.10008.1.2.4.51',
  jpegLossless: '1.2.840.10008.1.2.4.57',
  jpegLosslessSv1: '1.2.840.10008.1.2.4.70',
  rle: '1.2.840.10008.1.2.5',
} as const

function tagString(ds: DicomDataSet, tag: string, fallback = '') {
  return ds.string(tag)?.trim() || fallback
}

function transferSyntax(ds: DicomDataSet) {
  return tagString(ds, 'x00020010', TS.explicitLE)
}

function isJpegTransfer(ts: string) {
  return (
    ts === TS.jpegBaseline ||
    ts === TS.jpegExtended ||
    ts === TS.jpegLossless ||
    ts === TS.jpegLosslessSv1
  )
}

function isUncompressed(ts: string) {
  return ts === TS.implicitLE || ts === TS.explicitLE || ts === TS.explicitBE || ts === ''
}

function littleEndian(ts: string) {
  return ts !== TS.explicitBE
}

function fragmentBytes(byteArray: Uint8Array, frag: DicomFragment): Uint8Array {
  // dicom-parser: `position` is absolute in byteArray; `offset` is often 0-based within pixel data
  const start =
    typeof frag.position === 'number' && frag.position > 0 ? frag.position : frag.offset
  return byteArray.subarray(start, start + frag.length)
}

function isJpegLosslessBitstream(bytes: Uint8Array) {
  // Look for SOF3 (0xFFC3) — JPEG lossless
  for (let i = 0; i < Math.min(bytes.length - 1, 512); i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xc3) return true
  }
  return false
}

function decodeJpegLosslessToPixels(
  jpegBytes: Uint8Array,
  rows: number,
  cols: number,
  slope: number,
  intercept: number,
): { pixels: Float32Array; min: number; max: number; bitsAllocated: number } {
  const decoder = new JpegLosslessDecoder()
  // Pass a standalone copy so the decoder owns a contiguous ArrayBuffer
  const copy = Uint8Array.from(jpegBytes)
  const decoded = decoder.decode(copy.buffer) as ArrayBuffer | Uint16Array | Int16Array | Uint8Array
  const outRows = rows
  const outCols = cols
  const count = outRows * outCols
  const pixels = new Float32Array(count)
  let min = Infinity
  let max = -Infinity

  let samples: ArrayLike<number>
  let bitsAllocated = 16
  if (decoded instanceof Uint16Array || decoded instanceof Int16Array) {
    samples = decoded
    bitsAllocated = 16
  } else if (decoded instanceof Uint8Array) {
    samples = decoded
    bitsAllocated = 8
  } else if (decoded instanceof ArrayBuffer) {
    // Prefer 16-bit for DICOM MR/CT lossless
    if (decoded.byteLength >= count * 2) {
      samples = new Uint16Array(decoded)
      bitsAllocated = 16
    } else {
      samples = new Uint8Array(decoded)
      bitsAllocated = 8
    }
  } else {
    throw new Error('Formato de saída JPEG Lossless inesperado')
  }

  const n = Math.min(count, samples.length)
  for (let i = 0; i < n; i++) {
    const v = samples[i] * slope + intercept
    pixels[i] = v
    if (v < min) min = v
    if (v > max) max = v
  }
  return { pixels, min, max, bitsAllocated }
}

async function decodeJpegBaselineToPixels(
  jpegBytes: Uint8Array,
  rows: number,
  cols: number,
): Promise<{ pixels: Float32Array; min: number; max: number }> {
  const copy = jpegBytes.slice()
  const blob = new Blob([copy], { type: 'image/jpeg' })
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas indisponível para JPEG')
    ctx.drawImage(bitmap, 0, 0)
    const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
    const outRows = rows || bitmap.height
    const outCols = cols || bitmap.width
    const pixels = new Float32Array(outRows * outCols)
    let min = Infinity
    let max = -Infinity
    for (let y = 0; y < outRows; y++) {
      for (let x = 0; x < outCols; x++) {
        const sy = Math.min(bitmap.height - 1, y)
        const sx = Math.min(bitmap.width - 1, x)
        const o = (sy * bitmap.width + sx) * 4
        const v = 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2]
        pixels[y * outCols + x] = v
        if (v < min) min = v
        if (v > max) max = v
      }
    }
    return { pixels, min, max }
  } finally {
    bitmap.close()
  }
}

function pickJpegFragment(
  fragments: DicomFragment[],
  frameIndex: number,
  basicOffsetTable?: number[],
): DicomFragment | undefined {
  // Prefer fragments that look like JPEG payloads (skip tiny BOT stubs).
  const jpegFrags = fragments.filter((f) => f.length > 100)
  if (jpegFrags.length > 0) {
    return jpegFrags[Math.min(frameIndex, jpegFrags.length - 1)] ?? jpegFrags[0]
  }
  if (basicOffsetTable && basicOffsetTable.length > frameIndex) {
    // Fall back to BOT-ordered fragments when lengths are small/unusual.
    return fragments[Math.min(frameIndex + 1, fragments.length - 1)] ?? fragments[0]
  }
  return fragments[Math.min(frameIndex, fragments.length - 1)] ?? fragments[0]
}

async function decodeJpegToPixels(
  byteArray: Uint8Array,
  fragments: DicomFragment[],
  rows: number,
  cols: number,
  ts: string,
  slope: number,
  intercept: number,
  frameIndex = 0,
  basicOffsetTable?: number[],
): Promise<{ pixels: Float32Array; min: number; max: number; bitsAllocated: number }> {
  const frag = pickJpegFragment(fragments, frameIndex, basicOffsetTable)
  if (!frag) throw new Error('Fragmentos JPEG em falta')
  const jpegBytes = fragmentBytes(byteArray, frag)
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    throw new Error('Fragmento JPEG inválido (sem marcador SOI)')
  }

  const lossless =
    ts === TS.jpegLossless ||
    ts === TS.jpegLosslessSv1 ||
    isJpegLosslessBitstream(jpegBytes)

  if (lossless) {
    return decodeJpegLosslessToPixels(jpegBytes, rows, cols, slope, intercept)
  }

  const baseline = await decodeJpegBaselineToPixels(jpegBytes, rows, cols)
  return { ...baseline, bitsAllocated: 8 }
}

function decodeUncompressedPixels(
  ds: DicomDataSet,
  rows: number,
  cols: number,
  ts: string,
  frameIndex = 0,
): {
  pixels: Float32Array
  bitsAllocated: number
  pixelRepresentation: number
  slope: number
  intercept: number
  min: number
  max: number
} {
  const bitsAllocated = ds.uint16('x00280100') ?? 16
  const bitsStored = ds.uint16('x00280101') ?? bitsAllocated
  const pixelRepresentation = ds.uint16('x00280103') ?? 0
  const slope = ds.floatString('x00281053') ?? 1
  const intercept = ds.floatString('x00281052') ?? 0
  const samples = ds.uint16('x00280002') ?? 1
  const planar = ds.uint16('x00280006') ?? 0
  const element = ds.elements.x7fe00010 as DicomElement | undefined
  if (!element) {
    throw new Error('Pixel Data (7FE0,0010) não encontrado')
  }
  if (element.encapsulatedPixelData || element.fragments?.length) {
    throw new Error('Pixel data encapsulado (comprimido) — use JPEG Baseline ou DICOM não comprimido')
  }

  const count = rows * cols
  const bytesPerSample = bitsAllocated <= 8 ? 1 : 2
  const frameBytes = count * Math.max(1, samples) * bytesPerSample
  const pixels = new Float32Array(count)
  const ba = ds.byteArray
  const offset = element.dataOffset + frameIndex * frameBytes
  if (offset + Math.min(frameBytes, count) > ba.byteLength + ba.byteOffset) {
    throw new Error(`Frame ${frameIndex + 1} fora do Pixel Data`)
  }
  const le = littleEndian(ts)
  const mask = bitsStored < 16 ? (1 << bitsStored) - 1 : 0xffff
  let min = Infinity
  let max = -Infinity

  if (samples > 1) {
    // RGB / colour — convert to luminance
    const bpp = bitsAllocated === 8 ? 1 : 2
    for (let i = 0; i < count; i++) {
      let r: number
      let g: number
      let b: number
      if (bitsAllocated === 8) {
        if (planar === 0) {
          const o = offset + i * 3
          r = ba[o]
          g = ba[o + 1]
          b = ba[o + 2]
        } else {
          r = ba[offset + i]
          g = ba[offset + count + i]
          b = ba[offset + count * 2 + i]
        }
      } else {
        const view = new DataView(ba.buffer, ba.byteOffset + offset)
        if (planar === 0) {
          const o = i * 6
          r = view.getUint16(o, le) & mask
          g = view.getUint16(o + 2, le) & mask
          b = view.getUint16(o + 4, le) & mask
        } else {
          r = view.getUint16(i * 2, le) & mask
          g = view.getUint16((count + i) * 2, le) & mask
          b = view.getUint16((count * 2 + i) * 2, le) & mask
        }
      }
      void bpp
      const v = 0.2126 * r + 0.7152 * g + 0.0722 * b
      const scaled = v * slope + intercept
      pixels[i] = scaled
      if (scaled < min) min = scaled
      if (scaled > max) max = scaled
    }
  } else if (bitsAllocated <= 8) {
    for (let i = 0; i < count; i++) {
      let raw = ba[offset + i] & (bitsStored < 8 ? (1 << bitsStored) - 1 : 0xff)
      if (pixelRepresentation === 1 && raw & (1 << (bitsStored - 1))) {
        raw -= 1 << bitsStored
      }
      const v = raw * slope + intercept
      pixels[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  } else {
    const view = new DataView(ba.buffer, ba.byteOffset + offset, count * 2)
    for (let i = 0; i < count; i++) {
      let raw =
        pixelRepresentation === 1 ? view.getInt16(i * 2, le) : view.getUint16(i * 2, le)
      if (pixelRepresentation === 0) raw = raw & mask
      else if (bitsStored < 16) {
        // Sign-extend stored bits
        const signBit = 1 << (bitsStored - 1)
        raw = raw & mask
        if (raw & signBit) raw -= 1 << bitsStored
      }
      const v = raw * slope + intercept
      pixels[i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  }

  return { pixels, bitsAllocated, pixelRepresentation, slope, intercept, min, max }
}

function parseWindow(ds: DicomDataSet, fallbackCenter: number, fallbackWidth: number) {
  const wcRaw = tagString(ds, 'x00281050')
  const wwRaw = tagString(ds, 'x00281051')
  const center = wcRaw ? Number(wcRaw.split('\\')[0]) : fallbackCenter
  const width = wwRaw ? Number(wwRaw.split('\\')[0]) : fallbackWidth
  return {
    center: Number.isFinite(center) ? center : fallbackCenter,
    width: Number.isFinite(width) && width > 0 ? width : fallbackWidth,
  }
}

function parseSpacing(ds: DicomDataSet): [number, number] {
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

async function decodeFramePixels(
  ds: DicomDataSet,
  rows: number,
  cols: number,
  frameIndex = 0,
): Promise<{
  pixels: Float32Array
  bitsAllocated: number
  pixelRepresentation: number
  slope: number
  intercept: number
  min: number
  max: number
  photometricInterpretation: string
}> {
  const ts = transferSyntax(ds)
  const photometric = tagString(ds, 'x00280004', 'MONOCHROME2').toUpperCase()
  const element = ds.elements.x7fe00010 as DicomElement | undefined
  if (!element) throw new Error('Pixel Data (7FE0,0010) não encontrado')

  const encapsulated = Boolean(element.encapsulatedPixelData || element.fragments?.length)

  const slope = ds.floatString('x00281053') ?? 1
  const intercept = ds.floatString('x00281052') ?? 0
  const pixelRepresentation = ds.uint16('x00280103') ?? 0

  if (encapsulated || isJpegTransfer(ts)) {
    if (ts === TS.rle) {
      throw new Error('DICOM RLE comprimido ainda não suportado — exporte sem compressão')
    }
    if (
      ts.includes('1.2.840.10008.1.2.4.8') ||
      ts.includes('1.2.840.10008.1.2.4.9')
    ) {
      throw new Error('JPEG-LS / JPEG 2000 ainda não suportado — use JPEG Lossless/Baseline ou sem compressão')
    }
    if (!isJpegTransfer(ts) && !isUncompressed(ts) && ts !== '') {
      throw new Error(`Transfer Syntax comprimida não suportada (${ts})`)
    }
    const fragments = element.fragments
    if (!fragments?.length) {
      throw new Error('Pixel data JPEG encapsulado inválido')
    }
    try {
      const decoded = await decodeJpegToPixels(
        ds.byteArray,
        fragments,
        rows,
        cols,
        ts,
        slope,
        intercept,
        frameIndex,
        element.basicOffsetTable,
      )
      return {
        pixels: decoded.pixels,
        bitsAllocated: decoded.bitsAllocated,
        pixelRepresentation,
        slope,
        intercept,
        min: decoded.min,
        max: decoded.max,
        photometricInterpretation: photometric,
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      throw new Error(`Falha ao descodificar JPEG DICOM: ${detail}`)
    }
  }

  if (!isUncompressed(ts) && !isJpegTransfer(ts)) {
    throw new Error(
      `Transfer Syntax não suportada (${ts}). Use DICOM não comprimido ou JPEG (Baseline/Lossless).`,
    )
  }

  const decoded = decodeUncompressedPixels(ds, rows, cols, ts, frameIndex)
  return { ...decoded, photometricInterpretation: photometric }
}

function parseImagePositionZ(ds: DicomDataSet): number | undefined {
  const raw = tagString(ds, 'x00200032', '')
  if (!raw) return undefined
  const parts = raw.split('\\').map((p) => Number(p))
  if (parts.length >= 3 && Number.isFinite(parts[2])) return parts[2]
  return undefined
}

function sortFrames(frames: DicomFrame[]) {
  return [...frames].sort((a, b) => {
    const az = a.imagePositionZ
    const bz = b.imagePositionZ
    if (az != null && bz != null && az !== bz) return az - bz
    const ai = a.instanceNumber ?? 0
    const bi = b.instanceNumber ?? 0
    if (ai !== bi) return ai - bi
    return a.id.localeCompare(b.id)
  })
}

function normSeriesDesc(desc: string) {
  return desc.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Merge 1-frame series that belong to the same stack.
 * Anonymized exports often give every file a unique Series UID / description —
 * ignore description and merge by modality + series number + geometry first,
 * then by description + geometry, then by modality + geometry.
 */
function consolidateSeries(seriesList: Series[]): Series[] {
  const multi: Series[] = []
  const singles: Series[] = []

  for (const s of seriesList) {
    if (s.frames.length > 1) multi.push({ ...s, frames: sortFrames(s.frames) })
    else if (s.frames[0]) singles.push({ ...s, frames: [...s.frames] })
  }

  const mergeBy = (items: Series[], keyFn: (s: Series) => string) => {
    const map = new Map<string, Series>()
    for (const s of items) {
      const key = keyFn(s)
      const existing = map.get(key)
      if (existing) existing.frames.push(...s.frames)
      else map.set(key, { ...s, frames: [...s.frames] })
    }
    return [...map.values()].map((s) => ({ ...s, frames: sortFrames(s.frames) }))
  }

  // Pass 1: modality + seriesNumber + geometry (ignore description)
  let merged = mergeBy(
    singles,
    (s) =>
      `${s.modality}|${s.seriesNumber}|${s.frames[0].rows}x${s.frames[0].columns}`,
  )

  // Pass 1b: fold leftover singles into already-multi series with same seriesNumber+geometry
  {
    const still = merged.filter((s) => s.frames.length === 1)
    const stacked = merged.filter((s) => s.frames.length > 1)
    const leftovers: Series[] = []
    for (const s of still) {
      const host = [...stacked, ...multi].find(
        (m) =>
          m.modality === s.modality &&
          m.seriesNumber === s.seriesNumber &&
          m.frames[0]?.rows === s.frames[0].rows &&
          m.frames[0]?.columns === s.frames[0].columns,
      )
      if (host) host.frames = sortFrames([...host.frames, ...s.frames])
      else leftovers.push(s)
    }
    merged = [...stacked, ...leftovers]
  }

  // Pass 2: same modality + description + geometry (keeps T1 vs T2 apart)
  {
    const stillSingle = merged.filter((s) => s.frames.length === 1)
    const alreadyStacked = merged.filter((s) => s.frames.length > 1)
    if (stillSingle.length >= 2) {
      const byDesc = mergeBy(
        stillSingle,
        (s) =>
          `${s.modality}|${normSeriesDesc(s.seriesDescription)}|${s.frames[0].rows}x${s.frames[0].columns}`,
      )
      merged = [...alreadyStacked, ...byDesc]
    }
  }

  // Pass 3: if still mostly singletons, merge same modality + geometry
  {
    const stillSingle = merged.filter((s) => s.frames.length === 1)
    const alreadyStacked = merged.filter((s) => s.frames.length > 1)
    if (stillSingle.length >= 2) {
      const byGeom = mergeBy(
        stillSingle,
        (s) => `${s.modality}|${s.frames[0].rows}x${s.frames[0].columns}`,
      )
      merged = [...alreadyStacked, ...byGeom]
    }
  }

  return [...multi, ...merged]
    .map((s) => ({ ...s, frames: sortFrames(s.frames) }))
    .sort((a, b) => a.seriesNumber - b.seriesNumber)
}

export async function loadDicomFiles(
  files: File[],
  source: Study['source'] = 'local',
): Promise<{ studies: Study[]; errors: string[] }> {
  const framesByStudy = new Map<
    string,
    {
      study: Omit<Study, 'series'>
      seriesMap: Map<string, Series>
    }
  >()
  const errors: string[] = []
  // Files imported together without Study UID share one study
  const importBatchId = crypto.randomUUID()

  for (const file of files) {
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      const ds = parseDicom(buf)
      const rows = ds.uint16('x00280010')
      const cols = ds.uint16('x00280011')
      if (!rows || !cols) {
        errors.push(`${file.name}: rows/columns em falta`)
        continue
      }

      const numberOfFrames = Math.max(1, ds.intString('x00280008') || 1)
      const modality = (tagString(ds, 'x00080060', 'OT') as Modality) || 'OT'
      const studyUidExplicit = tagString(ds, 'x0020000d', '')
      const studyUid = studyUidExplicit || `batch-${importBatchId}`
      const seriesUidExplicit = tagString(ds, 'x0020000e', '')
      const seriesNumber = ds.intString('x00200011') ?? 1
      const seriesDescription = tagString(ds, 'x0008103e', `Série ${seriesNumber}`)
      // Never key by filename — anonymized DICOMs often lack Series UID
      const seriesUid =
        seriesUidExplicit ||
        `ser-${studyUid}-${seriesNumber}-${seriesDescription}-${rows}x${cols}-${modality}`
      const baseInstance = ds.intString('x00200013') ?? undefined
      const basePositionZ = parseImagePositionZ(ds)
      const spacingBetween =
        ds.floatString('x00180088') ?? ds.floatString('x00180050') ?? undefined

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
            institution: tagString(
              ds,
              'x00080080',
              source === 'orthanc' ? 'Orthanc' : 'Importação local',
            ),
            source,
          },
          seriesMap: new Map(),
        })
      }

      const entry = framesByStudy.get(studyUid)!
      if (!entry.seriesMap.has(seriesUid)) {
        entry.seriesMap.set(seriesUid, {
          id: seriesUid,
          seriesNumber,
          seriesDescription,
          modality,
          frames: [],
        })
      }

      for (let frameIndex = 0; frameIndex < numberOfFrames; frameIndex++) {
        const decoded = await decodeFramePixels(ds, rows, cols, frameIndex)
        const wl = parseWindow(
          ds,
          (decoded.min + decoded.max) / 2,
          Math.max(1, decoded.max - decoded.min || 1),
        )
        const instanceNumber =
          numberOfFrames > 1
            ? (baseInstance ?? 1) + frameIndex
            : baseInstance
        const imagePositionZ =
          basePositionZ != null && spacingBetween != null && numberOfFrames > 1
            ? basePositionZ + frameIndex * spacingBetween
            : basePositionZ

        const frame: DicomFrame = {
          id: `${file.name}-${instanceNumber ?? crypto.randomUUID()}-f${frameIndex}`,
          rows,
          columns: cols,
          bitsAllocated: decoded.bitsAllocated,
          pixelRepresentation: decoded.pixelRepresentation,
          slope: decoded.slope,
          intercept: decoded.intercept,
          pixelSpacing: parseSpacing(ds),
          windowCenter: wl.center,
          windowWidth: wl.width,
          photometricInterpretation: decoded.photometricInterpretation,
          pixels: decoded.pixels,
          min: decoded.min,
          max: decoded.max,
          instanceNumber,
          imagePositionZ,
        }
        entry.seriesMap.get(seriesUid)!.frames.push(frame)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn('Falha ao ler DICOM', file.name, err)
      errors.push(`${file.name}: ${msg}`)
    }
  }

  const studies: Study[] = []
  for (const { study, seriesMap } of framesByStudy.values()) {
    const series = consolidateSeries([...seriesMap.values()])
    if (series.length === 0) continue
    studies.push({
      ...study,
      modality: series[0].modality,
      series,
    })
  }

  // Anonymized batches often give EVERY file a unique Study UID → N studies × 1 frame.
  // Collapse those into real stacks so MPR works on imports, not only on the demo.
  return { studies: mergeFragmentedImportStudies(studies, importBatchId), errors }
}

/**
 * Merge studies from one import that are clearly fragments of the same stack
 * (unique Study UIDs per file is common after anonymization).
 */
function mergeFragmentedImportStudies(studies: Study[], batchId: string): Study[] {
  if (studies.length <= 1) return studies

  type FrameRef = { frame: DicomFrame; from: Study; series: Series }
  const buckets = new Map<string, FrameRef[]>()

  for (const study of studies) {
    for (const series of study.series) {
      for (const frame of series.frames) {
        const key = `${series.modality}|${frame.rows}x${frame.columns}`
        const list = buckets.get(key) || []
        list.push({ frame, from: study, series })
        buckets.set(key, list)
      }
    }
  }

  const used = new Set<string>()
  const out: Study[] = []

  for (const [key, refs] of buckets) {
    // Collapse when the batch produced many tiny studies/series.
    // Allow a couple of non-tiny peers so partial stacks still reunite.
    const uniqueStudies = new Set(refs.map((r) => r.from.id))
    const tinyCount = refs.filter((r) => r.series.frames.length <= 2).length
    const mostlyTiny = tinyCount >= Math.max(2, Math.ceil(refs.length * 0.7))
    if (uniqueStudies.size >= 2 && refs.length >= 2 && mostlyTiny) {
      const seed = refs[0].from
      const seedSeries = refs[0].series
      const frames = sortFrames(refs.map((r) => r.frame))
      const mergedId = `batch-${batchId}-${key.replace(/\|/g, '-')}`
      out.push({
        ...seed,
        id: mergedId,
        studyDescription:
          seed.studyDescription && !seed.studyDescription.includes('.')
            ? seed.studyDescription
            : `${seed.modality} stack (${frames.length} cortes)`,
        modality: seedSeries.modality,
        source: seed.source,
        series: [
          {
            id: `${mergedId}-ser`,
            seriesNumber: seedSeries.seriesNumber || 1,
            seriesDescription:
              seedSeries.seriesDescription || `Série ${seedSeries.seriesNumber || 1}`,
            modality: seedSeries.modality,
            frames,
          },
        ],
      })
      for (const r of refs) used.add(r.from.id)
      continue
    }
  }

  for (const study of studies) {
    if (!used.has(study.id)) out.push(study)
  }

  return out
}
