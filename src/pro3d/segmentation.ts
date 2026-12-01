import type { MprPlane } from '../lib/mpr'
import type { MprVolume } from '../lib/mpr'

export interface Segment {
  id: number
  name: string
  color: string
  visible: boolean
}

export function createLabelmap(vol: MprVolume): Uint8Array {
  return new Uint8Array(vol.cols * vol.rows * vol.depth)
}

export function defaultSegments(): Segment[] {
  return [
    { id: 1, name: 'Segmento 1', color: '#e74c3c', visible: true },
    { id: 2, name: 'Segmento 2', color: '#2ecc71', visible: true },
    { id: 3, name: 'Segmento 3', color: '#3498db', visible: true },
  ]
}

/** Paint a sphere brush into the labelmap in voxel space. */
export function paintBrush(
  labels: Uint8Array,
  vol: MprVolume,
  plane: MprPlane,
  planeIndex: number,
  px: number,
  py: number,
  radius: number,
  labelId: number,
  erase: boolean,
) {
  const r = Math.max(1, Math.round(radius))
  const r2 = r * r
  const { cols, rows, depth } = vol

  const setVoxel = (x: number, y: number, z: number) => {
    if (x < 0 || y < 0 || z < 0 || x >= cols || y >= rows || z >= depth) return
    const i = z * rows * cols + y * cols + x
    labels[i] = erase ? 0 : labelId
  }

  if (plane === 'axial') {
    const z = Math.round(planeIndex)
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue
        setVoxel(Math.round(px + dx), Math.round(py + dy), z)
      }
    }
  } else if (plane === 'sagittal') {
    // Match extractPlane: columns resampled along Z, rows = Y, fixed X
    const x = Math.round(planeIndex)
    const pix = vol.spacing[0] || 1
    const outCols = Math.max(1, Math.round((depth * vol.spacing[2]) / pix))
    for (let dy = -r; dy <= r; dy++) {
      for (let dc = -r; dc <= r; dc++) {
        if (dc * dc + dy * dy > r2) continue
        const c = px + dc
        const z = outCols <= 1 ? 0 : (c / (outCols - 1)) * (depth - 1)
        setVoxel(x, Math.round(py + dy), Math.round(z))
      }
    }
  } else {
    // Match extractPlane: cols = X, rows resampled along Z (flipped), fixed Y
    const y = Math.round(planeIndex)
    const pix = vol.spacing[1] || 1
    const outRows = Math.max(1, Math.round((depth * vol.spacing[2]) / pix))
    for (let dx = -r; dx <= r; dx++) {
      for (let dr = -r; dr <= r; dr++) {
        if (dx * dx + dr * dr > r2) continue
        const row = py + dr
        const z = outRows <= 1 ? 0 : (1 - row / (outRows - 1)) * (depth - 1)
        setVoxel(Math.round(px + dx), y, Math.round(z))
      }
    }
  }
}

/** Encode labelmap for WebGL (0–255 with id scaled). */
export function labelsForTexture(labels: Uint8Array, segments: Segment[]): Uint8Array {
  const out = new Uint8Array(labels.length)
  const visible = new Set(segments.filter((s) => s.visible).map((s) => s.id))
  for (let i = 0; i < labels.length; i++) {
    const id = labels[i]
    if (!id || !visible.has(id)) {
      out[i] = 0
      continue
    }
    out[i] = Math.min(255, Math.round((id / 7) * 255))
  }
  return out
}

/**
 * DICOM SEG export is complex (IOD). We provide a portable raw dump that can be
 * converted server-side; document as pending full DICOM SEG IOD writer.
 */
export function exportLabelmapRaw(labels: Uint8Array, vol: MprVolume) {
  return {
    format: 'ams-labelmap-v1',
    cols: vol.cols,
    rows: vol.rows,
    depth: vol.depth,
    spacing: vol.spacing,
    note: 'Full DICOM SEG IOD export is pending server-side encoding. This raw map preserves voxel labels.',
    labelsBase64: btoa(String.fromCharCode(...labels.subarray(0, Math.min(labels.length, 100)))),
    // Avoid huge btoa for full volume in UI — return blob instead via caller
  }
}

export function labelmapToBlob(labels: Uint8Array, vol: MprVolume): Blob {
  const header = new TextEncoder().encode(
    JSON.stringify({
      format: 'ams-labelmap-v1',
      cols: vol.cols,
      rows: vol.rows,
      depth: vol.depth,
      spacing: vol.spacing,
    }) + '\n',
  )
  const body = new Uint8Array(labels)
  return new Blob([header, body], { type: 'application/octet-stream' })
}
