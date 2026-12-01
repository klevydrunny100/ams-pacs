import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import {
  buildVolume,
  extractPlane,
  planeCount,
  type MprPlane,
  type MprVolume,
} from '../lib/mpr'
import type { DicomFrame, Series, Study } from '../lib/types'
import { VolumeRenderer, type ClipState, type RenderQuality } from './VolumeRenderer'
import {
  PROJECTION_LABELS,
  VR_PRESETS,
  defaultPresetForModality,
  type ProjectionMode,
  type VrPreset,
  type VrPresetId,
} from './presets'
import {
  createLabelmap,
  defaultSegments,
  importLabelmapBlob,
  labelmapToBlob,
  labelsForTexture,
  paintBrush,
  segmentToObj,
  segmentVolumeMm3,
  type Segment,
} from './segmentation'
import { probeOrthanc } from './orthancClient'
import './Professional3D.css'

type ToolMode =
  | 'select'
  | 'pan'
  | 'rotate'
  | 'zoom'
  | 'paint'
  | 'erase'
  | 'clip'
  | 'measure'
  | 'angle'
  | 'roi'

interface MeasureItem {
  id: string
  kind: 'distance' | 'angle' | 'roi'
  plane: MprPlane
  pts: { x: number; y: number }[]
  value: number
  unit: string
}

interface Props {
  study: Study
  series: Series
  onClose: () => void
}

const VIEW_KEY = 'ams-3dpro-view-v1'

function frameToImageData(frame: DicomFrame): ImageData {
  const img = new ImageData(frame.columns, frame.rows)
  const lo = frame.windowCenter - frame.windowWidth / 2
  const hi = frame.windowCenter + frame.windowWidth / 2
  const span = Math.max(1e-3, hi - lo)
  for (let i = 0; i < frame.pixels.length; i++) {
    const t = (frame.pixels[i] - lo) / span
    const g = Math.max(0, Math.min(255, Math.round(t * 255)))
    const o = i * 4
    img.data[o] = g
    img.data[o + 1] = g
    img.data[o + 2] = g
    img.data[o + 3] = 255
  }
  return img
}

function drawFrameToCanvas(
  canvas: HTMLCanvasElement,
  frame: ReturnType<typeof extractPlane>,
  labelsOverlay: ImageData | null,
  cross?: { v: number; h: number },
  measureOverlay?: { pts: { x: number; y: number }[]; kind: string }[],
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.max(1, Math.floor(canvas.clientWidth * dpr))
  const h = Math.max(1, Math.floor(canvas.clientHeight * dpr))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const imageData = frameToImageData(frame)
  const scale = Math.min(w / frame.columns, h / frame.rows)
  const dw = frame.columns * scale
  const dh = frame.rows * scale
  const ox = (w - dw) / 2
  const oy = (h - dh) / 2
  ctx.fillStyle = '#050b11'
  ctx.fillRect(0, 0, w, h)
  const tmp = document.createElement('canvas')
  tmp.width = frame.columns
  tmp.height = frame.rows
  tmp.getContext('2d')!.putImageData(imageData, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(tmp, ox, oy, dw, dh)
  if (labelsOverlay) {
    const lc = document.createElement('canvas')
    lc.width = labelsOverlay.width
    lc.height = labelsOverlay.height
    lc.getContext('2d')!.putImageData(labelsOverlay, 0, 0)
    ctx.globalAlpha = 0.45
    ctx.drawImage(lc, ox, oy, dw, dh)
    ctx.globalAlpha = 1
  }
  if (cross) {
    ctx.strokeStyle = 'rgba(255, 220, 60, 0.85)'
    ctx.lineWidth = 1 * dpr
    const cx = ox + cross.v * dw
    const cy = oy + cross.h * dh
    ctx.beginPath()
    ctx.moveTo(cx, oy)
    ctx.lineTo(cx, oy + dh)
    ctx.moveTo(ox, cy)
    ctx.lineTo(ox + dw, cy)
    ctx.stroke()
  }
  if (measureOverlay?.length) {
    ctx.strokeStyle = 'rgba(0, 220, 200, 0.95)'
    ctx.fillStyle = 'rgba(0, 220, 200, 0.95)'
    ctx.lineWidth = 1.5 * dpr
    for (const m of measureOverlay) {
      const pts = m.pts.map((p) => ({ x: ox + p.x * scale, y: oy + p.y * scale }))
      if (m.kind === 'roi' && pts.length === 2) {
        const x = Math.min(pts[0].x, pts[1].x)
        const y = Math.min(pts[0].y, pts[1].y)
        ctx.strokeRect(x, y, Math.abs(pts[1].x - pts[0].x), Math.abs(pts[1].y - pts[0].y))
      } else {
        ctx.beginPath()
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
        ctx.stroke()
        for (const p of pts) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }
}

function planeLabelOverlay(
  vol: MprVolume,
  labels: Uint8Array,
  segments: Segment[],
  plane: MprPlane,
  index: number,
  hasLabels: boolean,
): ImageData | null {
  if (!hasLabels) return null
  const frame = extractPlane(vol, plane, index)
  const img = new ImageData(frame.columns, frame.rows)
  const { cols, rows, depth } = vol
  const byId = new Map(segments.map((s) => [s.id, s]))
  for (let y = 0; y < frame.rows; y++) {
    for (let x = 0; x < frame.columns; x++) {
      let id = 0
      if (plane === 'axial') {
        const z = Math.max(0, Math.min(depth - 1, Math.round(index)))
        id = labels[z * rows * cols + y * cols + x] || 0
      } else if (plane === 'sagittal') {
        const xi = Math.max(0, Math.min(cols - 1, Math.round(index)))
        const z = Math.round((x / Math.max(1, frame.columns - 1)) * (depth - 1))
        id = labels[z * rows * cols + y * cols + xi] || 0
      } else {
        const yi = Math.max(0, Math.min(rows - 1, Math.round(index)))
        const z = Math.round((1 - y / Math.max(1, frame.rows - 1)) * (depth - 1))
        id = labels[z * rows * cols + yi * cols + x] || 0
      }
      const p = (y * frame.columns + x) * 4
      const seg = byId.get(id)
      if (!id || !seg || !seg.visible) {
        img.data[p + 3] = 0
        continue
      }
      const r = parseInt(seg.color.slice(1, 3), 16) || 200
      const g = parseInt(seg.color.slice(3, 5), 16) || 80
      const b = parseInt(seg.color.slice(5, 7), 16) || 80
      img.data[p] = r
      img.data[p + 1] = g
      img.data[p + 2] = b
      img.data[p + 3] = Math.round(160 * seg.opacity)
    }
  }
  return img
}

function angleDeg(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const n1 = Math.hypot(v1x, v1y)
  const n2 = Math.hypot(v2x, v2y)
  if (n1 < 1e-6 || n2 < 1e-6) return 0
  return (Math.acos(Math.max(-1, Math.min(1, dot / (n1 * n2)))) * 180) / Math.PI
}

function downloadText(filename: string, text: string, mime = 'text/plain') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: mime }))
  a.download = filename
  a.click()
}

function downloadBlob(filename: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
}

export function Professional3DWorkspace({ study, series, onClose }: Props) {
  const vol = useMemo(() => buildVolume(series, 0), [series])
  const [ready, setReady] = useState(false)
  const [indices, setIndices] = useState(() => ({
    axial: Math.floor(vol.depth / 2),
    sagittal: Math.floor(vol.cols / 2),
    coronal: Math.floor(vol.rows / 2),
  }))
  const [activePlane, setActivePlane] = useState<MprPlane>('axial')
  const [tool, setTool] = useState<ToolMode>('rotate')
  const [presetId, setPresetId] = useState<VrPresetId>(defaultPresetForModality(series.modality))
  const [custom, setCustom] = useState<VrPreset>(() => ({ ...VR_PRESETS.find((p) => p.id === 'custom')! }))
  const [opacity, setOpacity] = useState(0.7)
  const [wlCenter, setWlCenter] = useState(300)
  const [wlWidth, setWlWidth] = useState(1500)
  const [threshold, setThreshold] = useState(0.35)
  const [projection, setProjection] = useState<ProjectionMode>('vr')
  const [quality, setQuality] = useState<RenderQuality>('medium')
  const [brush, setBrush] = useState(4)
  const [segments, setSegments] = useState<Segment[]>(() => defaultSegments())
  const [activeSeg, setActiveSeg] = useState(1)
  const [labels, setLabels] = useState(() => createLabelmap(vol))
  const [clip, setClip] = useState<ClipState>({
    enabled: false,
    xMin: 0,
    yMin: 0,
    zMin: 0,
    xMax: 1,
    yMax: 1,
    zMax: 1,
  })
  const [error, setError] = useState('')
  const [orthancStatus, setOrthancStatus] = useState('A verificar Orthanc…')
  const [draftPts, setDraftPts] = useState<{ x: number; y: number }[]>([])
  const [measures, setMeasures] = useState<MeasureItem[]>([])
  const [history, setHistory] = useState<string[]>([])
  const [renderMode, setRenderMode] = useState('WebGL2')
  const [segVolumeText, setSegVolumeText] = useState('')

  const axRef = useRef<HTMLCanvasElement>(null)
  const sagRef = useRef<HTMLCanvasElement>(null)
  const corRef = useRef<HTMLCanvasElement>(null)
  const vrRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<VolumeRenderer | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  const pushHistory = (msg: string) => {
    const stamp = new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setHistory((h) => [`${stamp} · ${msg}`, ...h].slice(0, 40))
  }

  const activePresetBase = useMemo(() => {
    if (presetId === 'custom') return custom
    return VR_PRESETS.find((p) => p.id === presetId) || VR_PRESETS[0]
  }, [presetId, custom])

  const livePreset: VrPreset = useMemo(
    () => ({
      ...activePresetBase,
      opacity,
      windowCenter: wlCenter,
      windowWidth: wlWidth,
      threshold,
      mode: projection,
    }),
    [activePresetBase, opacity, wlCenter, wlWidth, threshold, projection],
  )

  useEffect(() => {
    void probeOrthanc().then((r) => setOrthancStatus(r.detail))
  }, [])

  useEffect(() => {
    const canvas = vrRef.current
    if (!canvas) return
    try {
      const renderer = new VolumeRenderer(canvas)
      renderer.setVolume(vol, livePreset)
      renderer.setQuality(quality)
      renderer.setProjection(projection)
      rendererRef.current = renderer
      setRenderMode(renderer.usingCpuFallback ? 'CPU fallback' : 'WebGL2 VR')
      setError('')
      setReady(true)
      pushHistory(`Volume carregado ${vol.cols}×${vol.rows}×${vol.depth}`)
      return () => {
        renderer.destroy()
        rendererRef.current = null
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao iniciar Volume Rendering')
      setReady(false)
      return
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once per volume
  }, [vol])

  // Split renderer updates so opacity/clip/tool don't re-normalize the whole volume.
  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    r.setPreset(livePreset)
    r.setProjection(projection)
    r.setQuality(quality)
  }, [livePreset, projection, quality])

  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    r.segVisible = true
    // Defer heavy label texture rebuild so brush strokes stay responsive.
    const id = window.setTimeout(() => {
      r.setSegmentation(labelsForTexture(labels, segments))
    }, 40)
    return () => window.clearTimeout(id)
  }, [labels, segments])

  useEffect(() => {
    rendererRef.current?.setClip(clip)
  }, [clip])

  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    if (tool === 'pan' || tool === 'rotate' || tool === 'zoom') r.setInteractMode(tool)
  }, [tool])

  const [labelDirty, setLabelDirty] = useState(false)
  const hasLabels = labelDirty

  useEffect(() => {
    const ax = axRef.current
    const sag = sagRef.current
    const cor = corRef.current
    if (!ax || !sag || !cor) return
    let cancelled = false
    const raf = requestAnimationFrame(() => {
      if (cancelled) return
      const overlaysFor = (plane: MprPlane) =>
        [
          ...measures.filter((m) => m.plane === plane).map((m) => ({ pts: m.pts, kind: m.kind })),
          ...(activePlane === plane && draftPts.length
            ? [{ pts: draftPts, kind: tool === 'angle' ? 'angle' : tool === 'roi' ? 'roi' : 'distance' }]
            : []),
        ]
      drawFrameToCanvas(
        ax,
        extractPlane(vol, 'axial', indices.axial),
        planeLabelOverlay(vol, labels, segments, 'axial', indices.axial, hasLabels),
        {
          v: indices.sagittal / Math.max(1, vol.cols - 1),
          h: indices.coronal / Math.max(1, vol.rows - 1),
        },
        overlaysFor('axial'),
      )
      drawFrameToCanvas(
        sag,
        extractPlane(vol, 'sagittal', indices.sagittal),
        planeLabelOverlay(vol, labels, segments, 'sagittal', indices.sagittal, hasLabels),
        {
          v: indices.axial / Math.max(1, vol.depth - 1),
          h: indices.coronal / Math.max(1, vol.rows - 1),
        },
        overlaysFor('sagittal'),
      )
      drawFrameToCanvas(
        cor,
        extractPlane(vol, 'coronal', indices.coronal),
        planeLabelOverlay(vol, labels, segments, 'coronal', indices.coronal, hasLabels),
        {
          v: indices.sagittal / Math.max(1, vol.cols - 1),
          h: 1 - indices.axial / Math.max(1, vol.depth - 1),
        },
        overlaysFor('coronal'),
      )
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [vol, indices, labels, segments, measures, draftPts, activePlane, tool, hasLabels])

  const applyPreset = (id: VrPresetId) => {
    const p = id === 'custom' ? custom : VR_PRESETS.find((x) => x.id === id) || VR_PRESETS[0]
    setPresetId(id)
    setOpacity(p.opacity)
    setWlCenter(p.windowCenter)
    setWlWidth(p.windowWidth)
    setThreshold(p.threshold)
    setProjection(p.mode)
    pushHistory(`Preset ${p.label}`)
  }

  const onMprPointer = (plane: MprPlane, canvas: HTMLCanvasElement, e: ReactPointerEvent) => {
    setActivePlane(plane)
    const frame = extractPlane(vol, plane, indices[plane])
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = canvas.width
    const h = canvas.height
    const scale = Math.min(w / frame.columns, h / frame.rows)
    const dw = frame.columns * scale
    const dh = frame.rows * scale
    const ox = (w - dw) / 2
    const oy = (h - dh) / 2
    const x = ((e.clientX - rect.left) * dpr - ox) / scale
    const y = ((e.clientY - rect.top) * dpr - oy) / scale
    if (x < 0 || y < 0 || x >= frame.columns || y >= frame.rows) return

    if (tool === 'measure' || tool === 'roi' || tool === 'angle') {
      const need = tool === 'angle' ? 3 : 2
      const next = [...draftPts, { x, y }]
      if (next.length < need) {
        setDraftPts(next)
        return
      }
      let value = 0
      let unit = ''
      if (tool === 'measure') {
        const dx = (next[1].x - next[0].x) * (frame.pixelSpacing[1] || vol.spacing[1] || 1)
        const dy = (next[1].y - next[0].y) * (frame.pixelSpacing[0] || vol.spacing[0] || 1)
        value = Math.sqrt(dx * dx + dy * dy)
        unit = 'mm'
      } else if (tool === 'roi') {
        const ww = Math.abs(next[1].x - next[0].x) * (frame.pixelSpacing[1] || vol.spacing[1] || 1)
        const hh = Math.abs(next[1].y - next[0].y) * (frame.pixelSpacing[0] || vol.spacing[0] || 1)
        value = ww * hh
        unit = 'mm²'
      } else {
        value = angleDeg(next[0], next[1], next[2])
        unit = '°'
      }
      const item: MeasureItem = {
        id: `${Date.now()}`,
        kind: tool === 'measure' ? 'distance' : tool === 'roi' ? 'roi' : 'angle',
        plane,
        pts: next,
        value,
        unit,
      }
      setMeasures((m) => [...m, item])
      setDraftPts([])
      pushHistory(`${item.kind} ${value.toFixed(1)} ${unit}`)
      return
    }

    if (tool === 'paint' || tool === 'erase') {
      const next = labels.slice()
      paintBrush(next, vol, plane, indices[plane], x, y, brush, activeSeg, tool === 'erase')
      setLabels(next)
      if (tool === 'paint') setLabelDirty(true)
      return
    }

    // select / navigate crosshair
    if (plane === 'axial') {
      setIndices((s) => ({ ...s, sagittal: Math.round(x), coronal: Math.round(y) }))
    } else if (plane === 'sagittal') {
      setIndices((s) => ({
        ...s,
        axial: Math.round((x / Math.max(1, frame.columns - 1)) * (vol.depth - 1)),
        coronal: Math.round(y),
      }))
    } else {
      setIndices((s) => ({
        ...s,
        sagittal: Math.round(x),
        axial: Math.round((1 - y / Math.max(1, frame.rows - 1)) * (vol.depth - 1)),
      }))
    }
  }

  const onWheelPlane = (plane: MprPlane, e: ReactWheelEvent) => {
    e.preventDefault()
    const max = planeCount(vol, plane) - 1
    const dir = e.deltaY > 0 ? 1 : -1
    setIndices((s) => ({
      ...s,
      [plane]: Math.max(0, Math.min(max, s[plane] + dir)),
    }))
  }

  const saveView = () => {
    const payload = {
      presetId,
      opacity,
      wlCenter,
      wlWidth,
      threshold,
      projection,
      quality,
      clip,
      camera: rendererRef.current?.camera,
    }
    localStorage.setItem(VIEW_KEY, JSON.stringify(payload))
    pushHistory('Configuração de visualização guardada')
  }

  const loadView = () => {
    try {
      const raw = localStorage.getItem(VIEW_KEY)
      if (!raw) {
        setError('Nenhuma configuração guardada')
        return
      }
      const p = JSON.parse(raw) as {
        presetId: VrPresetId
        opacity: number
        wlCenter: number
        wlWidth: number
        threshold: number
        projection: ProjectionMode
        quality: RenderQuality
        clip: ClipState
        camera?: { rotX: number; rotY: number; zoom: number; panX: number; panY: number }
      }
      setPresetId(p.presetId)
      setOpacity(p.opacity)
      setWlCenter(p.wlCenter)
      setWlWidth(p.wlWidth)
      setThreshold(p.threshold)
      setProjection(p.projection)
      setQuality(p.quality)
      setClip(p.clip)
      if (rendererRef.current && p.camera) {
        rendererRef.current.camera = { ...p.camera }
        rendererRef.current.paint()
      }
      pushHistory('Configuração de visualização recuperada')
    } catch {
      setError('Falha ao ler configuração guardada')
    }
  }

  const calcSegVolume = () => {
    const r = segmentVolumeMm3(labels, vol, activeSeg)
    const text = `Seg ${activeSeg}: ${r.voxels} voxels · ${(r.mm3 / 1000).toFixed(2)} cm³`
    setSegVolumeText(text)
    pushHistory(text)
  }

  const logoSrc = `${import.meta.env.BASE_URL}ams-pacs-logo-header.png`

  return (
    <div className="pro3d-root" role="dialog" aria-label="AMS PACS 3D PRO">
      <div className="pro3d-top">
        <div className="brand">
          <img className="pro3d-logo" src={logoSrc} alt="AMS PACS" />
          <div>
            <strong>AMS PACS · 3D PRO</strong>
            <div className="meta">
              {study.patientName} · {study.patientId} · {study.studyDescription || series.seriesDescription}{' '}
              · {series.modality} · série {series.seriesDescription || series.id}
            </div>
          </div>
        </div>
        <div className="spacer" />
        <button type="button" onClick={saveView}>
          Guardar vista
        </button>
        <button type="button" onClick={loadView}>
          Recuperar vista
        </button>
        <button
          type="button"
          onClick={() => {
            const a = document.createElement('a')
            a.href = rendererRef.current?.capturePng() || ''
            a.download = `ams-3dpro-${Date.now()}.png`
            a.click()
            pushHistory('Captura 3D')
          }}
        >
          Capturar
        </button>
        <button type="button" onClick={onClose}>
          Voltar ao visualizador
        </button>
      </div>

      {error ? <div className="pro3d-error">{error}</div> : null}

      <div className="pro3d-main">
        <aside className="pro3d-rail" aria-label="Ferramentas 3D PRO">
          {(
            [
              ['select', 'Selecionar', '⊕'],
              ['pan', 'Mover', '✥'],
              ['rotate', 'Rotação', '↻'],
              ['zoom', 'Zoom', '⌕'],
              ['paint', 'Segmentar', '✎'],
              ['erase', 'Apagar', '⌫'],
              ['clip', 'Clipping', '✂'],
              ['measure', 'Distância', '↔'],
              ['angle', 'Ângulo', '∠'],
              ['roi', 'ROI', '▭'],
            ] as const
          ).map(([id, label, ico]) => (
            <button
              key={id}
              type="button"
              className={tool === id ? 'on' : ''}
              title={label}
              onClick={() => {
                setTool(id)
                setDraftPts([])
                if (id === 'clip') setClip((c) => ({ ...c, enabled: true }))
              }}
            >
              <span className="ico">{ico}</span>
              {label}
            </button>
          ))}
          <button
            type="button"
            title="Capturar"
            onClick={() => {
              const a = document.createElement('a')
              a.href = rendererRef.current?.capturePng() || ''
              a.download = `ams-3dpro-${Date.now()}.png`
              a.click()
            }}
          >
            <span className="ico">▣</span>
            Captura
          </button>
        </aside>

        <div className="pro3d-center">
          <div className="pro3d-vr-wrap">
            <span className="pro3d-vr-tag">
              3D · {PROJECTION_LABELS[projection]} · arrastar=
              {tool === 'pan' ? 'pan' : tool === 'zoom' ? 'zoom' : 'rodar'}
            </span>
            <div className="pro3d-orient" title="Orientação anatómica (aprox.)">
              A/P
              <br />
              L/R
            </div>
            <canvas ref={vrRef} />
          </div>
          <div className="pro3d-mpr-row">
            <div className={`pro3d-pane ${activePlane === 'axial' ? 'active' : ''}`}>
              <span className="tag">
                AXIAL · {indices.axial + 1}/{vol.depth}
              </span>
              <canvas
                ref={axRef}
                onPointerDown={(e) => axRef.current && onMprPointer('axial', axRef.current, e)}
                onWheel={(e) => onWheelPlane('axial', e)}
              />
            </div>
            <div className={`pro3d-pane ${activePlane === 'sagittal' ? 'active' : ''}`}>
              <span className="tag">
                SAGITAL · {indices.sagittal + 1}/{vol.cols}
              </span>
              <canvas
                ref={sagRef}
                onPointerDown={(e) => sagRef.current && onMprPointer('sagittal', sagRef.current, e)}
                onWheel={(e) => onWheelPlane('sagittal', e)}
              />
            </div>
            <div className={`pro3d-pane ${activePlane === 'coronal' ? 'active' : ''}`}>
              <span className="tag">
                CORONAL · {indices.coronal + 1}/{vol.rows}
              </span>
              <canvas
                ref={corRef}
                onPointerDown={(e) => corRef.current && onMprPointer('coronal', corRef.current, e)}
                onWheel={(e) => onWheelPlane('coronal', e)}
              />
            </div>
          </div>
        </div>

        <aside className="pro3d-side">
          <h3>Presets anatómicos</h3>
          <div className="pro3d-note">
            Presets de renderização — não são segmentações anatómicas automáticas.
          </div>
          <div className="pro3d-preset-grid">
            {VR_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={presetId === p.id ? 'on' : ''}
                onClick={() => applyPreset(p.id)}
                title={p.note}
              >
                {p.label}
              </button>
            ))}
          </div>

          <h3>Projeção</h3>
          <div className="pro3d-proj-row">
            {(['vr', 'mip', 'minip', 'aip'] as ProjectionMode[]).map((m) => (
              <button
                key={m}
                type="button"
                className={projection === m ? 'on' : ''}
                onClick={() => {
                  setProjection(m)
                  pushHistory(`Projeção ${PROJECTION_LABELS[m]}`)
                }}
              >
                {PROJECTION_LABELS[m]}
              </button>
            ))}
          </div>

          <h3>Renderização</h3>
          <label>
            Opacidade
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.01}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
            />
          </label>
          <label>
            Window Center
            <input
              type="number"
              value={wlCenter}
              onChange={(e) => {
                const v = Number(e.target.value)
                setWlCenter(v)
                setPresetId('custom')
                setCustom((c) => ({ ...c, windowCenter: v }))
              }}
            />
          </label>
          <label>
            Window Width
            <input
              type="number"
              value={wlWidth}
              onChange={(e) => {
                const v = Number(e.target.value)
                setWlWidth(v)
                setPresetId('custom')
                setCustom((c) => ({ ...c, windowWidth: v }))
              }}
            />
          </label>
          <label>
            Threshold TF
            <input
              type="range"
              min={0}
              max={0.9}
              step={0.01}
              value={threshold}
              onChange={(e) => {
                const v = Number(e.target.value)
                setThreshold(v)
                setPresetId('custom')
                setCustom((c) => ({ ...c, threshold: v }))
              }}
            />
          </label>
          <label>
            Qualidade
            <select
              value={quality}
              onChange={(e) => {
                setQuality(e.target.value as RenderQuality)
                pushHistory(`Qualidade ${e.target.value}`)
              }}
            >
              <option value="low">Baixa (rápida)</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              rendererRef.current?.resetCamera()
              pushHistory('Reset câmara')
            }}
          >
            Reset visualização
          </button>

          <h3>Clipping</h3>
          <label>
            <input
              type="checkbox"
              checked={clip.enabled}
              onChange={(e) => setClip((c) => ({ ...c, enabled: e.target.checked }))}
            />{' '}
            Ativar planos de corte
          </label>
          {(['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={clip[k]}
                disabled={!clip.enabled}
                onChange={(e) => setClip((c) => ({ ...c, [k]: Number(e.target.value) }))}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              const reset = {
                enabled: false,
                xMin: 0,
                yMin: 0,
                zMin: 0,
                xMax: 1,
                yMax: 1,
                zMax: 1,
              }
              setClip(reset)
              rendererRef.current?.resetClip()
              pushHistory('Reset clipping')
            }}
          >
            Reset clipping
          </button>

          <h3>Segmentação</h3>
          <label>
            Pincel
            <input
              type="range"
              min={1}
              max={20}
              value={brush}
              onChange={(e) => setBrush(Number(e.target.value))}
            />
          </label>
          <div className="pro3d-seg-list">
            {segments.map((s) => (
              <div key={s.id} className="pro3d-seg-row">
                <input
                  type="radio"
                  name="seg"
                  checked={activeSeg === s.id}
                  onChange={() => setActiveSeg(s.id)}
                />
                <input
                  type="color"
                  value={s.color}
                  onChange={(e) =>
                    setSegments((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, color: e.target.value } : x)),
                    )
                  }
                />
                <input
                  type="text"
                  value={s.name}
                  onChange={(e) =>
                    setSegments((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)),
                    )
                  }
                />
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={s.opacity}
                  title="Opacidade overlay"
                  onChange={(e) =>
                    setSegments((prev) =>
                      prev.map((x) =>
                        x.id === s.id ? { ...x, opacity: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
                <input
                  type="checkbox"
                  checked={s.visible}
                  title="Visível"
                  onChange={(e) =>
                    setSegments((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, visible: e.target.checked } : x)),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const nextId = Math.max(0, ...segments.map((s) => s.id)) + 1
              if (nextId > 7) return
              setSegments((prev) => [
                ...prev,
                {
                  id: nextId,
                  name: `Segmento ${nextId}`,
                  color: `#${((Math.sin(nextId * 2.1) * 0.5 + 0.5) * 0xffffff | 0)
                    .toString(16)
                    .padStart(6, '0')}`,
                  visible: true,
                  opacity: 0.55,
                },
              ])
              setActiveSeg(nextId)
              pushHistory(`Novo segmento ${nextId}`)
            }}
          >
            Novo segmento
          </button>
          <button type="button" onClick={calcSegVolume}>
            Volume do segmento ativo
          </button>
          {segVolumeText ? <div className="pro3d-note">{segVolumeText}</div> : null}
          <button
            type="button"
            onClick={() => {
              downloadBlob(`ams-seg-${Date.now()}.labelmap`, labelmapToBlob(labels, vol, segments))
              pushHistory('Export labelmap')
            }}
          >
            Exportar labelmap
          </button>
          <button type="button" onClick={() => importRef.current?.click()}>
            Importar labelmap
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".labelmap,application/octet-stream"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const parsed = await importLabelmapBlob(file, vol)
                if (!parsed) {
                  setError('Formato de labelmap não reconhecido')
                  return
                }
                setLabels(parsed.labels)
                setLabelDirty(true)
                if (parsed.segments?.length) setSegments(parsed.segments)
                pushHistory('Labelmap importado')
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Falha no import')
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              const obj = segmentToObj(labels, vol, activeSeg)
              downloadText(`ams-seg-${activeSeg}-${Date.now()}.obj`, obj)
              pushHistory('Export OBJ (preview mesh)')
            }}
          >
            Exportar OBJ (segmento)
          </button>

          <h3>Medições</h3>
          <div className="pro3d-note">
            Distância / ROI: 2 cliques. Ângulo: 3 cliques. Unidades DICOM (mm / mm² / °).
          </div>
          {measures.map((m) => (
            <div key={m.id} className="pro3d-note">
              {m.kind} · {m.plane} · {m.value.toFixed(1)} {m.unit}{' '}
              <button
                type="button"
                onClick={() => {
                  setMeasures((list) => list.filter((x) => x.id !== m.id))
                  pushHistory('Medição removida')
                }}
              >
                Remover
              </button>
            </div>
          ))}

          <h3>Histórico</h3>
          <div className="pro3d-history">
            {history.length ? history.map((h, i) => <div key={`${h}-${i}`}>{h}</div>) : '—'}
          </div>

          <h3>Orthanc / DICOMweb</h3>
          <div className="pro3d-note">{orthancStatus}</div>
          <div className="pro3d-note">
            Volume da série AMS aberta. QIDO/WADO-RS via proxy <code>/orthanc/dicom-web</code>.
            Integração futura com AMS PACS IA preparada via histórico de operações.
          </div>
          <div className="pro3d-note">
            Protótipo de visualização — não é dispositivo médico certificado. Pixels originais do
            exame não são alterados.
          </div>
        </aside>
      </div>

      <div className="pro3d-bottom">
        {!ready ? (
          <span className="pro3d-loading">
            <span className="dot" /> A reconstruir volume…
          </span>
        ) : (
          <span>
            Estado: <strong>pronto</strong>
          </span>
        )}
        <span>
          Volume: <strong>{vol.cols}×{vol.rows}×{vol.depth}</strong>
        </span>
        <span>
          Spacing:{' '}
          <strong>
            {vol.spacing.map((n) => n.toFixed(2)).join(' × ')} mm
          </strong>
        </span>
        <span>
          Render: <strong>{renderMode}</strong> · {PROJECTION_LABELS[projection]} · {quality}
        </span>
        <span>
          Modalidade: <strong>{series.modality}</strong>
        </span>
      </div>
    </div>
  )
}
