export type VrPresetId = 'bone' | 'lung' | 'soft' | 'vascular' | 'mr' | 'custom'
export type ProjectionMode = 'vr' | 'mip' | 'minip' | 'aip'

export interface VrPreset {
  id: VrPresetId
  label: string
  /** Opacity multiplier 0–1 (VR only) */
  opacity: number
  /** Window center/width applied before TF (HU-ish) */
  windowCenter: number
  windowWidth: number
  /** Transfer: density threshold 0–1 after W/L normalize */
  threshold: number
  /** RGB tint */
  color: [number, number, number]
  mode: ProjectionMode
  note: string
}

/** Anatomical rendering presets — NOT automatic anatomical segmentations. */
export const VR_PRESETS: VrPreset[] = [
  {
    id: 'bone',
    label: 'Bone',
    opacity: 0.85,
    windowCenter: 300,
    windowWidth: 1500,
    threshold: 0.35,
    color: [0.95, 0.92, 0.85],
    mode: 'vr',
    note: 'Preset de renderização para realçar densidades ósseas (não é segmentação).',
  },
  {
    id: 'lung',
    label: 'Lung',
    opacity: 0.45,
    windowCenter: -600,
    windowWidth: 1500,
    threshold: 0.15,
    color: [0.55, 0.75, 0.95],
    mode: 'vr',
    note: 'Preset de janela pulmonar / baixa densidade.',
  },
  {
    id: 'soft',
    label: 'Soft Tissue',
    opacity: 0.55,
    windowCenter: 40,
    windowWidth: 400,
    threshold: 0.2,
    color: [0.9, 0.55, 0.45],
    mode: 'vr',
    note: 'Preset de tecidos moles (janela mediastino/abdómen típica).',
  },
  {
    id: 'vascular',
    label: 'Vascular',
    opacity: 0.7,
    windowCenter: 300,
    windowWidth: 600,
    threshold: 0.45,
    color: [0.95, 0.25, 0.2],
    mode: 'vr',
    note: 'Preset para contraste vascular (requer contraste no exame).',
  },
  {
    id: 'mr',
    label: 'MR Default',
    opacity: 0.5,
    windowCenter: 400,
    windowWidth: 800,
    threshold: 0.25,
    color: [0.75, 0.85, 0.95],
    mode: 'vr',
    note: 'Preset genérico MR — ajuste W/L ao protocolo.',
  },
  {
    id: 'custom',
    label: 'Custom',
    opacity: 0.6,
    windowCenter: 40,
    windowWidth: 400,
    threshold: 0.25,
    color: [0.85, 0.85, 0.9],
    mode: 'vr',
    note: 'Parâmetros editáveis pelo utilizador.',
  },
]

export const PROJECTION_LABELS: Record<ProjectionMode, string> = {
  vr: 'Volume Rendering',
  mip: 'MIP',
  minip: 'MinIP',
  aip: 'AIP',
}

export function defaultPresetForModality(modality: string): VrPresetId {
  const m = modality.toUpperCase()
  if (m === 'MR' || m === 'MRI') return 'mr'
  return 'bone'
}
