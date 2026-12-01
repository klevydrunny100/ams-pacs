export type Modality = 'CT' | 'MR' | 'CR' | 'DX' | 'US' | 'MG' | 'PT' | 'XA' | 'OT'

export type Tool =
  | 'wl'
  | 'zoom'
  | 'pan'
  | 'rotate'
  | 'probe'
  | 'intensity'
  | 'length'
  | 'angle'
  | 'cobb'
  | 'polyline'
  | 'polygon'
  | 'ellipse'
  | 'rectangle'
  | 'arrow'
  | 'pencil'
  | 'ctr'
  | 'height'
  | 'hline'
  | 'calibrate'
  | 'mask'
  | 'annotate'
  | 'cine'
  | 'scroll'
  | 'magnifier'
  | 'crosshair'

/** MedDream-style MPR projection through a slab */
export type MprProjection = 'thin' | 'mip' | 'minip' | 'avg'

export type LayoutId = '1x1' | '1x2' | '2x2' | '1x3' | '2x3'

export interface WindowLevel {
  width: number
  center: number
}

export interface ViewportState {
  scale: number
  translation: { x: number; y: number }
  rotation: number
  hflip: boolean
  vflip: boolean
  invert: boolean
  wl: WindowLevel
}

export type MeasurementType =
  | 'length'
  | 'angle'
  | 'cobb'
  | 'polyline'
  | 'polygon'
  | 'probe'
  | 'text'
  | 'ellipse'
  | 'rectangle'
  | 'arrow'
  | 'pencil'
  | 'ctr'
  | 'height'
  | 'hline'
  | 'calibrate'
  | 'mask'

export interface Measurement {
  id: string
  type: MeasurementType
  points: { x: number; y: number }[]
  value?: string
  text?: string
}

export interface DicomFrame {
  id: string
  rows: number
  columns: number
  bitsAllocated: number
  pixelRepresentation: number
  slope: number
  intercept: number
  pixelSpacing: [number, number]
  windowCenter: number
  windowWidth: number
  photometricInterpretation?: string
  pixels: Float32Array
  min: number
  max: number
  /** DICOM Instance Number (0020,0013) — used to order stacks */
  instanceNumber?: number
  /** Image Position Patient Z (0020,0032) when available */
  imagePositionZ?: number
}

export interface Series {
  id: string
  seriesNumber: number
  seriesDescription: string
  modality: Modality
  frames: DicomFrame[]
}

export interface Study {
  id: string
  patientName: string
  patientId: string
  patientSex: 'M' | 'F' | 'O'
  patientAge: string
  studyDate: string
  studyTime: string
  studyDescription: string
  accessionNumber: string
  modality: Modality
  referringPhysician: string
  institution: string
  series: Series[]
  source: 'demo' | 'local' | 'orthanc'
}

export const WL_PRESETS: Record<string, WindowLevel> = {
  Abdomen: { width: 400, center: 40 },
  Pulmão: { width: 1500, center: -600 },
  Osso: { width: 2000, center: 300 },
  Cérebro: { width: 80, center: 40 },
  Mediastino: { width: 350, center: 50 },
  Fígado: { width: 150, center: 30 },
  Soft: { width: 400, center: 40 },
}

export function defaultViewport(frame?: DicomFrame): ViewportState {
  const photo = (frame?.photometricInterpretation || 'MONOCHROME2').toUpperCase()
  return {
    scale: 1,
    translation: { x: 0, y: 0 },
    rotation: 0,
    hflip: false,
    vflip: false,
    invert: photo.includes('MONOCHROME1'),
    wl: {
      width: frame?.windowWidth ?? 400,
      center: frame?.windowCenter ?? 40,
    },
  }
}
