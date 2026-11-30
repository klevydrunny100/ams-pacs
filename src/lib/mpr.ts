import type { DicomFrame, Series, Study } from './types'

export type MprPlane = 'axial' | 'sagittal' | 'coronal'

export interface MprVolume {
  sourceSeriesId: string
  cols: number
  rows: number
  depth: number
  /** row spacing (y), col spacing (x), slice spacing (z) in mm */
  spacing: [number, number, number]
  /** contiguous Float32Array depth * rows * cols */
  data: Float32Array
  windowCenter: number
  windowWidth: number
  photometricInterpretation?: string
  min: number
  max: number
}

export function canBuildMpr(series: Series | undefined | null): boolean {
  return Boolean(series && series.frames.length >= 2)
}

function sortStackFrames(frames: DicomFrame[]) {
  return frames.slice().sort((a, b) => {
    const az = a.imagePositionZ
    const bz = b.imagePositionZ
    if (az != null && bz != null && az !== bz) return az - bz
    const ai = a.instanceNumber ?? 0
    const bi = b.instanceNumber ?? 0
    if (ai !== bi) return ai - bi
    return a.id.localeCompare(b.id)
  })
}

function mergeSameGeometry(seriesList: Series[], seed: Series): Series | null {
  const f0 = seed.frames[0]
  if (!f0) return null
  const frames = sortStackFrames(
    seriesList
      .filter(
        (s) =>
          s.modality === seed.modality &&
          s.frames[0]?.rows === f0.rows &&
          s.frames[0]?.columns === f0.columns,
      )
      .flatMap((s) => s.frames),
  )
  if (frames.length < 2) return null
  return { ...seed, id: `${seed.id}-mpr-merged`, frames }
}

/**
 * Pick a multi-slice stack for MPR. Prefers the active series; otherwise merges
 * same-geometry series in the study (common after anonymized 1-file-per-series imports).
 */
export function resolveMprSeries(
  study: Study | undefined | null,
  series: Series | undefined | null,
): Series | null {
  if (!study) return null

  if (series) {
    if (canBuildMpr(series)) return series
    const merged = mergeSameGeometry(study.series, series)
    if (merged) return merged
  }

  // Any multi-frame series in the study
  const multi = study.series.find((s) => s.frames.length >= 2)
  if (multi) return multi

  // Merge each geometry group
  for (const s of study.series) {
    const merged = mergeSameGeometry(study.series, s)
    if (merged) return merged
  }
  return null
}

/**
 * When anonymization split each file into its own study, gather same-geometry
 * frames across local studies so MPR still works after import.
 */
export function resolveMprAcrossStudies(
  studies: Study[],
  seedStudy: Study | undefined | null,
  seedSeries?: Series | undefined | null,
): Series | null {
  const direct = resolveMprSeries(seedStudy, seedSeries ?? seedStudy?.series[0] ?? null)
  if (direct && direct.frames.length >= 2) return direct
  if (!seedStudy) return null

  const seed = seedSeries || seedStudy.series[0]
  const f0 = seed?.frames[0]
  if (!f0 || !seed) return null

  const pool = studies.filter(
    (s) => s.source === 'local' || s.id === seedStudy.id || s.patientId === seedStudy.patientId,
  )
  const frames = sortStackFrames(
    pool
      .flatMap((s) => s.series)
      .filter(
        (s) =>
          s.modality === seed.modality &&
          s.frames[0]?.rows === f0.rows &&
          s.frames[0]?.columns === f0.columns,
      )
      .flatMap((s) => s.frames),
  )
  if (frames.length < 2) return null
  return { ...seed, id: `${seed.id}-mpr-across`, frames }
}

/** True if this study (or the active series) can feed MPR. */
export function canOpenMpr(
  study: Study | undefined | null,
  series?: Series | undefined | null,
  allStudies?: Study[],
): boolean {
  if (resolveMprSeries(study, series ?? study?.series[0] ?? null)) return true
  if (allStudies && study) {
    return Boolean(resolveMprAcrossStudies(allStudies, study, series ?? undefined))
  }
  return false
}

/** First study that can feed MPR — host series for the tab, volumeSeries for reformats. */
export function findMprCapable(
  studies: Study[],
): { study: Study; hostSeries: Series; volumeSeries: Series } | null {
  for (const study of studies) {
    for (const host of study.series) {
      const volumeSeries = resolveMprSeries(study, host)
      if (volumeSeries && volumeSeries.frames.length >= 2) {
        return { study, hostSeries: host, volumeSeries }
      }
    }
  }
  return null
}

export function buildVolume(series: Series, sliceSpacingMm = 0): MprVolume {
  const frames = series.frames
  const depth = frames.length
  const rows = frames[0].rows
  const cols = frames[0].columns
  const data = new Float32Array(depth * rows * cols)
  let min = Infinity
  let max = -Infinity

  for (let z = 0; z < depth; z++) {
    const src = frames[z].pixels
    const expected = rows * cols
    const offset = z * expected
    const n = Math.min(expected, src.length)
    for (let i = 0; i < n; i++) {
      const v = src[i]
      data[offset + i] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  }

  const rowSp = frames[0].pixelSpacing[0] || 1
  const colSp = frames[0].pixelSpacing[1] || 1
  const zSp = sliceSpacingMm > 0 ? sliceSpacingMm : Math.max(rowSp, colSp)

  return {
    sourceSeriesId: series.id,
    cols,
    rows,
    depth,
    spacing: [rowSp, colSp, zSp],
    data,
    windowCenter: frames[0].windowCenter,
    windowWidth: frames[0].windowWidth,
    photometricInterpretation: frames[0].photometricInterpretation,
    min,
    max,
  }
}

function sampleNN(vol: MprVolume, x: number, y: number, z: number) {
  const xi = Math.max(0, Math.min(vol.cols - 1, Math.round(x)))
  const yi = Math.max(0, Math.min(vol.rows - 1, Math.round(y)))
  const zi = Math.max(0, Math.min(vol.depth - 1, Math.round(z)))
  return vol.data[zi * vol.rows * vol.cols + yi * vol.cols + xi]
}

/** Trilinear-ish sample (bilinear on z when fractional). */
function sample(vol: MprVolume, x: number, y: number, z: number) {
  const xi = Math.max(0, Math.min(vol.cols - 1, Math.round(x)))
  const yi = Math.max(0, Math.min(vol.rows - 1, Math.round(y)))
  if (z <= 0) return sampleNN(vol, xi, yi, 0)
  if (z >= vol.depth - 1) return sampleNN(vol, xi, yi, vol.depth - 1)
  const z0 = Math.floor(z)
  const z1 = z0 + 1
  const t = z - z0
  const a = vol.data[z0 * vol.rows * vol.cols + yi * vol.cols + xi]
  const b = vol.data[z1 * vol.rows * vol.cols + yi * vol.cols + xi]
  return a * (1 - t) + b * t
}

/** Extract one MPR plane as a DicomFrame (isotropic resampling). */
export function extractPlane(vol: MprVolume, plane: MprPlane, index: number): DicomFrame {
  let outRows: number
  let outCols: number
  let spacing: [number, number]
  let pixels: Float32Array

  if (plane === 'axial') {
    const z = Math.max(0, Math.min(vol.depth - 1, index))
    outRows = vol.rows
    outCols = vol.cols
    spacing = [vol.spacing[0], vol.spacing[1]]
    pixels = new Float32Array(outRows * outCols)
    const base = z * vol.rows * vol.cols
    pixels.set(vol.data.subarray(base, base + outRows * outCols))
  } else if (plane === 'sagittal') {
    // X fixed; Y vertical; Z along columns — resample to square pixels
    const x = Math.max(0, Math.min(vol.cols - 1, index))
    const pix = vol.spacing[0] || 1
    outRows = vol.rows
    outCols = Math.max(1, Math.round((vol.depth * vol.spacing[2]) / pix))
    spacing = [pix, pix]
    pixels = new Float32Array(outRows * outCols)
    for (let y = 0; y < outRows; y++) {
      for (let c = 0; c < outCols; c++) {
        const z = outCols <= 1 ? 0 : (c / (outCols - 1)) * (vol.depth - 1)
        pixels[y * outCols + c] = sample(vol, x, y, z)
      }
    }
  } else {
    // Coronal: Y fixed; X horizontal; Z vertical (superior up)
    const y = Math.max(0, Math.min(vol.rows - 1, index))
    const pix = vol.spacing[1] || 1
    outRows = Math.max(1, Math.round((vol.depth * vol.spacing[2]) / pix))
    outCols = vol.cols
    spacing = [pix, pix]
    pixels = new Float32Array(outRows * outCols)
    for (let r = 0; r < outRows; r++) {
      const z = outRows <= 1 ? 0 : (1 - r / (outRows - 1)) * (vol.depth - 1)
      for (let x = 0; x < outCols; x++) {
        pixels[r * outCols + x] = sample(vol, x, y, z)
      }
    }
  }

  return {
    id: `mpr-${plane}-${index}`,
    rows: outRows,
    columns: outCols,
    bitsAllocated: 16,
    pixelRepresentation: 1,
    slope: 1,
    intercept: 0,
    pixelSpacing: spacing,
    windowCenter: vol.windowCenter,
    windowWidth: vol.windowWidth,
    photometricInterpretation: vol.photometricInterpretation,
    pixels,
    min: vol.min,
    max: vol.max,
  }
}

export function planeCount(vol: MprVolume, plane: MprPlane) {
  if (plane === 'axial') return vol.depth
  if (plane === 'sagittal') return vol.cols
  return vol.rows
}

export function defaultMprIndices(vol: MprVolume) {
  return {
    axial: Math.floor(vol.depth / 2),
    sagittal: Math.floor(vol.cols / 2),
    coronal: Math.floor(vol.rows / 2),
  }
}
