import type { DicomFrame, Modality, Series, Study } from './types'

function hash(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function makeFrame(
  id: string,
  rows: number,
  columns: number,
  fill: (r: number, c: number, rows: number, cols: number) => number,
  wl: { width: number; center: number },
  spacing: [number, number] = [0.7, 0.7],
): DicomFrame {
  const pixels = new Float32Array(rows * columns)
  let min = Infinity
  let max = -Infinity
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const v = fill(r, c, rows, columns)
      pixels[r * columns + c] = v
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  return {
    id,
    rows,
    columns,
    bitsAllocated: 16,
    pixelRepresentation: 1,
    slope: 1,
    intercept: 0,
    pixelSpacing: spacing,
    windowCenter: wl.center,
    windowWidth: wl.width,
    pixels,
    min,
    max,
  }
}

function ctSlice(z: number, total: number) {
  const t = z / Math.max(1, total - 1)
  return (r: number, c: number, rows: number, cols: number) => {
    const x = (c / cols) * 2 - 1
    const y = (r / rows) * 2 - 1
    const body = Math.hypot(x * 1.05, y * 1.25)
    if (body > 0.92) return -1000 + hash(r * 31 + c + z) * 20

    let hu = -20 + hash(r * 17 + c * 13 + z) * 30

    // soft tissue ellipse
    if (Math.hypot(x * 1.1, y * 1.3) < 0.78) hu = 35 + hash(r + c + z) * 25

    // lungs
    const lungL = Math.hypot((x + 0.28) / 0.32, (y + 0.05) / 0.45)
    const lungR = Math.hypot((x - 0.28) / 0.32, (y + 0.05) / 0.45)
    if (lungL < 1 || lungR < 1) hu = -750 + hash(r * 3 + c + z) * 80

    // spine
    if (Math.abs(x) < 0.08 && y > 0.15 && y < 0.55) hu = 650 + hash(r + z) * 120

    // ribs
    const ang = Math.atan2(y, x)
    const rad = Math.hypot(x, y)
    if (Math.abs(rad - 0.72) < 0.035 && Math.abs(Math.sin(ang * 6 + t * 2)) > 0.55) {
      hu = 800 + hash(c + z) * 100
    }

    // aorta / heart shift with slice
    const heartY = -0.08 + t * 0.12
    if (Math.hypot((x + 0.05) / 0.22, (y - heartY) / 0.18) < 1) {
      hu = 55 + hash(r * 5 + c) * 20
    }

    // nodule demo on mid slices
    if (t > 0.4 && t < 0.55) {
      if (Math.hypot(x + 0.35, y + 0.1) < 0.045) hu = 120
    }

    return hu + (hash(r * 101 + c * 53 + z) - 0.5) * 8
  }
}

function mrSlice(z: number, total: number) {
  const t = z / Math.max(1, total - 1)
  return (r: number, c: number, rows: number, cols: number) => {
    const x = (c / cols) * 2 - 1
    const y = (r / rows) * 2 - 1
    const skull = Math.hypot(x * 0.95, y * 1.15)
    if (skull > 0.9) return 20 + hash(r + c) * 10
    if (skull > 0.82) return 180 + hash(r * 2 + c) * 40

    let v = 90 + hash(r * 9 + c * 7 + z) * 25
    // ventricles
    if (Math.hypot(x / 0.12, (y + 0.05) / 0.22) < 1) v = 35
    if (Math.hypot((x - 0.08) / 0.07, (y + 0.02) / 0.18) < 1) v = 30
    // cortex folds
    const fold = Math.sin((x + t * 0.2) * 18) * Math.cos(y * 14)
    if (skull < 0.78 && fold > 0.55) v = 140
    // lesion
    if (t > 0.45 && t < 0.6 && Math.hypot(x - 0.32, y + 0.18) < 0.07) v = 210
    return v
  }
}

function xrChest() {
  return (r: number, c: number, rows: number, cols: number) => {
    const x = (c / cols) * 2 - 1
    const y = (r / rows) * 2 - 1
    // Soft background (air / collimation)
    let v = 40 + hash(r * 2 + c) * 8
    const thorax = Math.hypot(x * 0.82, (y + 0.02) * 1.05)
    if (thorax < 1.02) v = 110 + hash(r * 5 + c * 3) * 12

    // Soft tissue / mediastinum
    if (Math.hypot(x * 0.95, (y + 0.05) * 1.15) < 0.78) {
      v = 145 + hash(r + c) * 10
    }

    // Lungs (darker on XR film = more exposure)
    const lungL = Math.hypot((x + 0.3) / 0.36, (y + 0.02) / 0.52)
    const lungR = Math.hypot((x - 0.3) / 0.36, (y + 0.02) / 0.52)
    if (lungL < 1 || lungR < 1) {
      v = 55 + hash(r * 11 + c * 7) * 18
      // subtle vessels
      const vessel = Math.sin((x + y) * 28) * Math.cos(y * 22)
      if (vessel > 0.65) v += 18
    }

    // Heart silhouette
    if (Math.hypot((x + 0.06) / 0.22, (y - 0.12) / 0.17) < 1) v = 165 + hash(r * 3 + c) * 8

    // Spine / mediastinal stripe
    if (Math.abs(x) < 0.05 && y > -0.15 && y < 0.65) v = 185 + hash(r) * 12

    // Diaphragm domes
    const diaphragm =
      Math.exp(-((y - 0.55 - 0.08 * Math.cos(x * 3)) ** 2) / 0.01) *
      Math.exp(-(x * x) / 0.55)
    if (diaphragm > 0.25) v = Math.max(v, 150 + diaphragm * 40)

    // Clavicles
    if (Math.abs(y + 0.52) < 0.028 && Math.abs(x) < 0.58) v = 210

    // Ribs (curved arcs — smooth, no banding)
    for (let k = 0; k < 6; k++) {
      const yy = -0.35 + k * 0.14
      const rib = Math.abs(y - yy - 0.08 * x * x) < 0.018 && Math.abs(x) > 0.12 && Math.abs(x) < 0.72
      if (rib) v = Math.min(235, v + 55)
    }

    return Math.max(0, Math.min(255, v + (hash(r * 3 + c) - 0.5) * 6))
  }
}

function usFrame(n: number) {
  return (r: number, c: number, rows: number, cols: number) => {
    const x = c / cols
    const y = r / rows
    // sector mask
    const cx = 0.5
    const cy = 0.08
    const dx = x - cx
    const dy = y - cy
    const ang = Math.atan2(dx, dy)
    const dist = Math.hypot(dx, dy)
    if (dist < 0.05 || dist > 0.92 || Math.abs(ang) > 0.7) return 8
    let v = 40 + hash(r * 19 + c * 7 + n) * 50
    // organ blob
    if (Math.hypot((x - 0.48) / 0.22, (y - 0.45) / 0.16) < 1) v = 120 + hash(r + n) * 40
    // vessel
    if (Math.abs(x - 0.5 - Math.sin(y * 6 + n * 0.2) * 0.03) < 0.02 && y > 0.3 && y < 0.75) {
      v = 30
    }
    // specular
    if (hash(r * 101 + c + n) > 0.985) v = 240
    return v
  }
}

function seriesFrom(
  id: string,
  number: number,
  description: string,
  modality: Modality,
  count: number,
  size: number,
  maker: (z: number, total: number) => (r: number, c: number, rows: number, cols: number) => number,
  wl: { width: number; center: number },
  spacing: [number, number] = [0.7, 0.7],
): Series {
  const frames: DicomFrame[] = []
  for (let z = 0; z < count; z++) {
    frames.push(
      makeFrame(`${id}-f${z}`, size, size, maker(z, count), wl, spacing),
    )
  }
  return {
    id,
    seriesNumber: number,
    seriesDescription: description,
    modality,
    frames,
  }
}

export function buildDemoStudies(): Study[] {
  const ctChest = seriesFrom(
    'ct-chest-ax',
    1,
    'TORAX AXIAL SEM CONTRASTE',
    'CT',
    48,
    256,
    ctSlice,
    { width: 1500, center: -600 },
    [0.68, 0.68],
  )
  const ctSoft = seriesFrom(
    'ct-chest-soft',
    2,
    'TORAX AXIAL JANELA MEDIASTINO',
    'CT',
    48,
    256,
    ctSlice,
    { width: 350, center: 50 },
    [0.68, 0.68],
  )

  const mrBrain = seriesFrom(
    'mr-brain-t2',
    1,
    'CRANIO T2 AXIAL',
    'MR',
    32,
    256,
    mrSlice,
    { width: 200, center: 100 },
    [0.9, 0.9],
  )
  const mrFlair = seriesFrom(
    'mr-brain-flair',
    2,
    'CRANIO FLAIR AXIAL',
    'MR',
    28,
    256,
    (z, total) => {
      const base = mrSlice(z, total)
      return (r, c, rows, cols) => base(r, c, rows, cols) * 0.85 + 20
    },
    { width: 180, center: 90 },
    [0.9, 0.9],
  )

  const xr = seriesFrom(
    'xr-pa',
    1,
    'TORAX PA',
    'CR',
    1,
    512,
    () => xrChest(),
    { width: 250, center: 128 },
    [0.14, 0.14],
  )

  const us = seriesFrom(
    'us-abd',
    1,
    'ABDOMEN SUPERIOR',
    'US',
    24,
    320,
    (z) => usFrame(z),
    { width: 220, center: 110 },
    [0.3, 0.3],
  )

  return [
    {
      id: 'demo-ct-001',
      patientName: 'SILVA^MARIA^ALICE',
      patientId: 'AMS-100245',
      patientSex: 'F',
      patientAge: '054Y',
      studyDate: '20260312',
      studyTime: '094512',
      studyDescription: 'TC DE TÓRAX',
      accessionNumber: 'ACC-784512',
      modality: 'CT',
      referringPhysician: 'Dr. Paulo Mendes',
      institution: 'Anytech Medical Service',
      series: [ctChest, ctSoft],
      source: 'demo',
    },
    {
      id: 'demo-mr-002',
      patientName: 'COSTA^JOÃO^PEDRO',
      patientId: 'AMS-100889',
      patientSex: 'M',
      patientAge: '041Y',
      studyDate: '20260318',
      studyTime: '151022',
      studyDescription: 'RM DE CRÂNIO',
      accessionNumber: 'ACC-791203',
      modality: 'MR',
      referringPhysician: 'Dra. Helena Rocha',
      institution: 'Anytech Medical Service',
      series: [mrBrain, mrFlair],
      source: 'demo',
    },
    {
      id: 'demo-xr-003',
      patientName: 'NUNES^ANA^BEATRIZ',
      patientId: 'AMS-101102',
      patientSex: 'F',
      patientAge: '029Y',
      studyDate: '20260320',
      studyTime: '083301',
      studyDescription: 'RX DE TÓRAX',
      accessionNumber: 'ACC-793011',
      modality: 'CR',
      referringPhysician: 'Dr. Rui Almeida',
      institution: 'Anytech Medical Service',
      series: [xr],
      source: 'demo',
    },
    {
      id: 'demo-us-004',
      patientName: 'FERREIRA^CARLOS',
      patientId: 'AMS-101445',
      patientSex: 'M',
      patientAge: '062Y',
      studyDate: '20260322',
      studyTime: '112215',
      studyDescription: 'US DE ABDOMEN',
      accessionNumber: 'ACC-794880',
      modality: 'US',
      referringPhysician: 'Dra. Sofia Lima',
      institution: 'Anytech Medical Service',
      series: [us],
      source: 'demo',
    },
  ]
}
