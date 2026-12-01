export type VrPresetId = 'ct-bone' | 'ct-soft' | 'ct-lung' | 'ct-angio' | 'mr-default' | 'mip'

export interface VrPreset {
  id: VrPresetId
  label: string
  /** Opacity multiplier 0–1 */
  opacity: number
  /** Window center/width applied before TF (HU-ish) */
  windowCenter: number
  windowWidth: number
  /** Transfer: density threshold 0–1 after W/L normalize */
  threshold: number
  /** RGB tint */
  color: [number, number, number]
  mode: 'vr' | 'mip'
}

export const VR_PRESETS: VrPreset[] = [
  {
    id: 'ct-bone',
    label: 'CT Osso',
    opacity: 0.85,
    windowCenter: 300,
    windowWidth: 1500,
    threshold: 0.35,
    color: [0.95, 0.92, 0.85],
    mode: 'vr',
  },
  {
    id: 'ct-soft',
    label: 'CT Tecidos',
    opacity: 0.55,
    windowCenter: 40,
    windowWidth: 400,
    threshold: 0.2,
    color: [0.9, 0.55, 0.45],
    mode: 'vr',
  },
  {
    id: 'ct-lung',
    label: 'CT Pulmão',
    opacity: 0.45,
    windowCenter: -600,
    windowWidth: 1500,
    threshold: 0.15,
    color: [0.55, 0.75, 0.95],
    mode: 'vr',
  },
  {
    id: 'ct-angio',
    label: 'CT Angio',
    opacity: 0.7,
    windowCenter: 300,
    windowWidth: 600,
    threshold: 0.45,
    color: [0.95, 0.25, 0.2],
    mode: 'vr',
  },
  {
    id: 'mr-default',
    label: 'MR Default',
    opacity: 0.5,
    windowCenter: 400,
    windowWidth: 800,
    threshold: 0.25,
    color: [0.75, 0.85, 0.95],
    mode: 'vr',
  },
  {
    id: 'mip',
    label: 'MIP 3D',
    opacity: 1,
    windowCenter: 40,
    windowWidth: 400,
    threshold: 0,
    color: [1, 1, 1],
    mode: 'mip',
  },
]
