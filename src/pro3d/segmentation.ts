import type { MprPlane, MprVolume } from '../lib/mpr'

export interface Segment {
  id: number
  name: string
  color: string
  visible: boolean
  /** Overlay opacity 0–1 */
  opacity: number
}

export function createLabelmap(vol: MprVolume): Uint8Array {
  return new Uint8Array(vol.cols * vol.rows * vol.depth)
}

export function defaultSegments(): Segment[] {
  return [
    { id: 1, name: 'Segmento 1', color: '#e74c3c', visible: true, opacity: 0.55 },
    { id: 2, name: 'Segmento 2', color: '#2ecc71', visible: true, opacity: 0.55 },
    { id: 3, name: 'Segmento 3', color: '#3498db', visible: true, opacity: 0.55 },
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

/** Voxel count and physical volume (mm³) for a segment id. */
export function segmentVolumeMm3(
  labels: Uint8Array,
  vol: MprVolume,
  segmentId: number,
): { voxels: number; mm3: number } {
  let voxels = 0
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === segmentId) voxels++
  }
  const voxelMm3 = (vol.spacing[0] || 1) * (vol.spacing[1] || 1) * (vol.spacing[2] || 1)
  return { voxels, mm3: voxels * voxelMm3 }
}

/**
 * Portable AMS labelmap (not full DICOM SEG IOD).
 * Full DICOM SEG encoding remains a documented pending server-side path.
 */
export function labelmapToBlob(labels: Uint8Array, vol: MprVolume, segments: Segment[]): Blob {
  const header = new TextEncoder().encode(
    JSON.stringify({
      format: 'ams-labelmap-v1',
      cols: vol.cols,
      rows: vol.rows,
      depth: vol.depth,
      spacing: vol.spacing,
      segments: segments.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
      })),
      note: 'Full DICOM SEG IOD export is pending. This raw map preserves voxel labels and spacing.',
    }) + '\n',
  )
  return new Blob([header, new Uint8Array(labels)], { type: 'application/octet-stream' })
}

/** Import AMS labelmap-v1 blob; returns null if incompatible. */
export async function importLabelmapBlob(
  file: File | Blob,
  vol: MprVolume,
): Promise<{ labels: Uint8Array; segments?: Segment[] } | null> {
  const buf = new Uint8Array(await file.arrayBuffer())
  const nl = buf.indexOf(0x0a)
  if (nl < 0) return null
  let meta: {
    format?: string
    cols?: number
    rows?: number
    depth?: number
    segments?: Array<{ id: number; name: string; color: string }>
  }
  try {
    meta = JSON.parse(new TextDecoder().decode(buf.subarray(0, nl)))
  } catch {
    return null
  }
  if (meta.format !== 'ams-labelmap-v1') return null
  if (meta.cols !== vol.cols || meta.rows !== vol.rows || meta.depth !== vol.depth) {
    throw new Error(
      `Labelmap incompatível: ${meta.cols}×${meta.rows}×${meta.depth} vs volume ${vol.cols}×${vol.rows}×${vol.depth}`,
    )
  }
  const body = buf.subarray(nl + 1)
  const expected = vol.cols * vol.rows * vol.depth
  if (body.length < expected) throw new Error('Labelmap truncado')
  const labels = new Uint8Array(expected)
  labels.set(body.subarray(0, expected))
  const segments = meta.segments?.map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    visible: true,
    opacity: 0.55,
  }))
  return { labels, segments }
}

/** Minimal OBJ of occupied voxels for a segment (preview / research use). */
export function segmentToObj(
  labels: Uint8Array,
  vol: MprVolume,
  segmentId: number,
  maxVoxels = 8000,
): string {
  const { cols, rows, depth, spacing } = vol
  const verts: string[] = []
  const faces: string[] = []
  let count = 0
  let vi = 1
  const sx = spacing[1] || 1
  const sy = spacing[0] || 1
  const sz = spacing[2] || 1
  const step = Math.max(1, Math.ceil(Math.cbrt((cols * rows * depth) / maxVoxels)))
  for (let z = 0; z < depth && count < maxVoxels; z += step) {
    for (let y = 0; y < rows && count < maxVoxels; y += step) {
      for (let x = 0; x < cols && count < maxVoxels; x += step) {
        if (labels[z * rows * cols + y * cols + x] !== segmentId) continue
        const px = x * sx
        const py = y * sy
        const pz = z * sz
        const hx = (sx * step) / 2
        const hy = (sy * step) / 2
        const hz = (sz * step) / 2
        // 8 corners of a cube
        const corners = [
          [px - hx, py - hy, pz - hz],
          [px + hx, py - hy, pz - hz],
          [px + hx, py + hy, pz - hz],
          [px - hx, py + hy, pz - hz],
          [px - hx, py - hy, pz + hz],
          [px + hx, py - hy, pz + hz],
          [px + hx, py + hy, pz + hz],
          [px - hx, py + hy, pz + hz],
        ]
        for (const c of corners) verts.push(`v ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`)
        const f = (a: number, b: number, c: number, d: number) =>
          faces.push(`f ${vi + a} ${vi + b} ${vi + c} ${vi + d}`)
        f(0, 1, 2, 3)
        f(4, 7, 6, 5)
        f(0, 4, 5, 1)
        f(2, 6, 7, 3)
        f(0, 3, 7, 4)
        f(1, 5, 6, 2)
        vi += 8
        count++
      }
    }
  }
  return [
    `# AMS PACS segment ${segmentId} — preview mesh (${count} voxels, step=${step})`,
    `# Not a clinical surface; geometry preserves DICOM spacing.`,
    ...verts,
    ...faces,
  ].join('\n')
}
