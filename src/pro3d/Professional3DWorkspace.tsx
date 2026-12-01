import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import {
  buildVolume,
  extractPlane,
  planeCount,
  type MprPlane,
  type MprVolume,
} from '../lib/mpr'
import type { DicomFrame, Series, Study } from '../lib/types'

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
import { VolumeRenderer, type ClipState } from './VolumeRenderer'
import { VR_PRESETS, type VrPresetId } from './presets'
import {
  createLabelmap,
  defaultSegments,
  labelmapToBlob,
  labelsForTexture,
  paintBrush,
  type Segment,
} from './segmentation'
import { probeOrthanc } from './orthancClient'
import './Professional3D.css'

type ToolMode = 'navigate' | 'paint' | 'erase' | 'measure' | 'roi'

interface Props {
  study: Study
  series: Series
  onClose: () => void
}

function drawFrameToCanvas(
  canvas: HTMLCanvasElement,
  frame: ReturnType<typeof extractPlane>,
  labelsOverlay: ImageData | null,
  cross?: { v: number; h: number },
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  const w = Math.max(1, Math.floor(cssW * dpr))
  const h = Math.max(1, Math.floor(cssH * dpr))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const imageData = frameToImageData(frame)
  // fit contain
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
  return { ox, oy, dw, dh, scale, dpr }
}

function planeLabelOverlay(
  vol: MprVolume,
  labels: Uint8Array,
  plane: MprPlane,
  index: number,
): ImageData | null {
  const frame = extractPlane(vol, plane, index)
  const img = new ImageData(frame.columns, frame.rows)
  const { cols, rows, depth } = vol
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
      if (!id) {
        img.data[p + 3] = 0
        continue
      }
      img.data[p] = (id * 70) % 255
      img.data[p + 1] = (id * 140) % 255
      img.data[p + 2] = (id * 210) % 255
      img.data[p + 3] = 160
    }
  }
  return img
}

export function Professional3DWorkspace({ study, series, onClose }: Props) {
  const vol = useMemo(() => buildVolume(series, 0), [series])
  const [indices, setIndices] = useState(() => ({
    axial: Math.floor(vol.depth / 2),
    sagittal: Math.floor(vol.cols / 2),
    coronal: Math.floor(vol.rows / 2),
  }))
  const [activePlane, setActivePlane] = useState<MprPlane>('axial')
  const [tool, setTool] = useState<ToolMode>('navigate')
  const [presetId, setPresetId] = useState<VrPresetId>(
    series.modality === 'MR' ? 'mr-default' : 'ct-bone',
  )
  const [opacity, setOpacity] = useState(0.7)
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
  const [measurePts, setMeasurePts] = useState<{ x: number; y: number }[]>([])
  const [roiPts, setRoiPts] = useState<{ x: number; y: number }[]>([])
  const [renderMode, setRenderMode] = useState('WebGL2')

  const axRef = useRef<HTMLCanvasElement>(null)
  const sagRef = useRef<HTMLCanvasElement>(null)
  const corRef = useRef<HTMLCanvasElement>(null)
  const vrRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<VolumeRenderer | null>(null)

  const preset = useMemo(() => {
    const base = VR_PRESETS.find((p) => p.id === presetId) || VR_PRESETS[0]
    return { ...base, opacity }
  }, [presetId, opacity])

  useEffect(() => {
    void probeOrthanc().then((r) => setOrthancStatus(r.detail))
  }, [])

  useEffect(() => {
    const canvas = vrRef.current
    if (!canvas) return
    try {
      const renderer = new VolumeRenderer(canvas)
      renderer.setVolume(vol, preset)
      rendererRef.current = renderer
      setRenderMode(renderer.usingCpuFallback ? 'CPU MIP (fallback)' : 'WebGL2 VR')
      setError('')
      return () => {
        renderer.destroy()
        rendererRef.current = null
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao iniciar Volume Rendering')
      return
    }
  }, [vol])

  useEffect(() => {
    const r = rendererRef.current
    if (!r) return
    r.setPreset(preset)
    r.segVisible = true
    r.setSegmentation(labelsForTexture(labels, segments))
    r.setClip(clip)
  }, [preset, labels, segments, clip])

  // Paint MPR canvases
  useEffect(() => {
    const ax = axRef.current
    const sag = sagRef.current
    const cor = corRef.current
    if (!ax || !sag || !cor) return
    const crossAx = {
      v: indices.sagittal / Math.max(1, vol.cols - 1),
      h: indices.coronal / Math.max(1, vol.rows - 1),
    }
    const crossSag = {
      v: indices.axial / Math.max(1, vol.depth - 1),
      h: indices.coronal / Math.max(1, vol.rows - 1),
    }
    const crossCor = {
      v: indices.sagittal / Math.max(1, vol.cols - 1),
      h: 1 - indices.axial / Math.max(1, vol.depth - 1),
    }
    drawFrameToCanvas(
      ax,
      extractPlane(vol, 'axial', indices.axial),
      planeLabelOverlay(vol, labels, 'axial', indices.axial),
      crossAx,
    )
    drawFrameToCanvas(
      sag,
      extractPlane(vol, 'sagittal', indices.sagittal),
      planeLabelOverlay(vol, labels, 'sagittal', indices.sagittal),
      crossSag,
    )
    drawFrameToCanvas(
      cor,
      extractPlane(vol, 'coronal', indices.coronal),
      planeLabelOverlay(vol, labels, 'coronal', indices.coronal),
      crossCor,
    )
  }, [vol, indices, labels])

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

    if (tool === 'measure') {
      const next = [...measurePts, { x, y }]
      if (next.length > 2) next.splice(0, next.length - 2)
      setMeasurePts(next)
      return
    }

    if (tool === 'roi') {
      const next = [...roiPts, { x, y }]
      if (next.length > 2) next.splice(0, next.length - 2)
      setRoiPts(next)
      return
    }

    if (tool === 'paint' || tool === 'erase') {
      const next = labels.slice()
      paintBrush(
        next,
        vol,
        plane,
        indices[plane],
        x,
        y,
        brush,
        activeSeg,
        tool === 'erase',
      )
      setLabels(next)
      return
    }

    // navigate: click moves crosshair / linked indices
    if (plane === 'axial') {
      setIndices((s) => ({
        ...s,
        sagittal: Math.round(x),
        coronal: Math.round(y),
      }))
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

  const measureMm =
    measurePts.length === 2
      ? (() => {
          const dx = (measurePts[1].x - measurePts[0].x) * (vol.spacing[1] || 1)
          const dy = (measurePts[1].y - measurePts[0].y) * (vol.spacing[0] || 1)
          return Math.sqrt(dx * dx + dy * dy)
        })()
      : null

  const roiAreaMm2 =
    roiPts.length === 2
      ? (() => {
          const w = Math.abs(roiPts[1].x - roiPts[0].x) * (vol.spacing[1] || 1)
          const h = Math.abs(roiPts[1].y - roiPts[0].y) * (vol.spacing[0] || 1)
          return w * h
        })()
      : null

  return (
    <div className="pro3d-root" role="dialog" aria-label="AMS PACS 3D Professional">
      <div className="pro3d-top">
        <div>
          <strong>AMS PACS · 3D Professional</strong>
          <div className="meta">
            {study.patientName} · {study.patientId} · {study.studyDescription || series.seriesDescription}{' '}
            · {series.modality} · {vol.cols}×{vol.rows}×{vol.depth} · spacing{' '}
            {vol.spacing.map((n) => n.toFixed(2)).join('×')} mm
          </div>
        </div>
        <div className="spacer" />
        <button
          type="button"
          onClick={() => {
            const a = document.createElement('a')
            a.href = rendererRef.current?.capturePng() || ''
            a.download = `ams-3d-${Date.now()}.png`
            a.click()
          }}
        >
          Capturar 3D
        </button>
        <button type="button" onClick={onClose}>
          Sair 3D Pro
        </button>
      </div>

      <div className="pro3d-tools">
        <button type="button" className={tool === 'navigate' ? 'on' : ''} onClick={() => setTool('navigate')}>
          Navegar
        </button>
        <button type="button" className={tool === 'paint' ? 'on' : ''} onClick={() => setTool('paint')}>
          Pintar segmento
        </button>
        <button type="button" className={tool === 'erase' ? 'on' : ''} onClick={() => setTool('erase')}>
          Apagar
        </button>
        <button type="button" className={tool === 'measure' ? 'on' : ''} onClick={() => setTool('measure')}>
          Distância
        </button>
        <button type="button" className={tool === 'roi' ? 'on' : ''} onClick={() => setTool('roi')}>
          ROI
        </button>
        <select
          value={presetId}
          onChange={(e) => setPresetId(e.target.value as VrPresetId)}
          title="Preset VR"
        >
          {VR_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={clip.enabled ? 'on' : ''}
          onClick={() => setClip((c) => ({ ...c, enabled: !c.enabled }))}
        >
          Clipping
        </button>
      </div>

      {error ? <div className="pro3d-error">{error}</div> : null}

      <div className="pro3d-body">
        <div className="pro3d-grid">
          <div className={`pro3d-pane ${activePlane === 'axial' ? 'active' : ''}`}>
            <span className="tag">AXIAL · {indices.axial + 1}/{vol.depth}</span>
            <canvas
              ref={axRef}
              onPointerDown={(e) => axRef.current && onMprPointer('axial', axRef.current, e)}
              onWheel={(e) => onWheelPlane('axial', e)}
            />
          </div>
          <div className={`pro3d-pane ${activePlane === 'sagittal' ? 'active' : ''}`}>
            <span className="tag">SAGITAL · {indices.sagittal + 1}/{vol.cols}</span>
            <canvas
              ref={sagRef}
              onPointerDown={(e) => sagRef.current && onMprPointer('sagittal', sagRef.current, e)}
              onWheel={(e) => onWheelPlane('sagittal', e)}
            />
          </div>
          <div className={`pro3d-pane ${activePlane === 'coronal' ? 'active' : ''}`}>
            <span className="tag">CORONAL · {indices.coronal + 1}/{vol.rows}</span>
            <canvas
              ref={corRef}
              onPointerDown={(e) => corRef.current && onMprPointer('coronal', corRef.current, e)}
              onWheel={(e) => onWheelPlane('coronal', e)}
            />
          </div>
          <div className="pro3d-pane">
            <span className="tag">3D VOLUME · arrastar=rodar · shift=pan · roda=zoom</span>
            <canvas ref={vrRef} />
          </div>
        </div>

        <aside className="pro3d-side">
          <h3>Volume Rendering</h3>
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

          <h3>Clipping</h3>
          <label>
            <input
              type="checkbox"
              checked={clip.enabled}
              onChange={(e) => setClip((c) => ({ ...c, enabled: e.target.checked }))}
            />{' '}
            Ativar planos de corte
          </label>
          {(['xMax', 'yMax', 'zMax'] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.01}
                value={clip[k]}
                disabled={!clip.enabled}
                onChange={(e) => setClip((c) => ({ ...c, [k]: Number(e.target.value) }))}
              />
            </label>
          ))}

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
                  title="Cor do segmento"
                  onChange={(e) =>
                    setSegments((prev) =>
                      prev.map((x) => (x.id === s.id ? { ...x, color: e.target.value } : x)),
                    )
                  }
                />
                <span style={{ color: s.color }}>{s.name}</span>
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
                  color: `#${((Math.sin(nextId) * 0.5 + 0.5) * 0xffffff).toString(16).slice(0, 6).padStart(6, '0')}`,
                  visible: true,
                },
              ])
              setActiveSeg(nextId)
            }}
          >
            Novo segmento
          </button>
          <button
            type="button"
            onClick={() => {
              const blob = labelmapToBlob(labels, vol)
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = `ams-seg-${Date.now()}.labelmap`
              a.click()
            }}
          >
            Exportar labelmap
          </button>

          <h3>Medição</h3>
          <div className="pro3d-note">
            {measureMm != null
              ? `Distância ≈ ${measureMm.toFixed(1)} mm (plano ativo; pixel spacing DICOM)`
              : 'Ferramenta Distância: 2 cliques num plano MPR.'}
          </div>
          <div className="pro3d-note">
            {roiAreaMm2 != null
              ? `ROI ≈ ${roiAreaMm2.toFixed(1)} mm² (retângulo no plano ativo)`
              : 'Ferramenta ROI: 2 cliques para definir o retângulo.'}
          </div>

          <h3>Render</h3>
          <div className="pro3d-note">{renderMode}</div>

          <h3>Orthanc / DICOMweb</h3>
          <div className="pro3d-note">{orthancStatus}</div>
          <div className="pro3d-note">
            Volume carregado a partir da série AMS já aberta (import local/demo). QIDO/WADO-RS estão
            implementados via proxy <code>/orthanc/dicom-web</code> — sem expor admin Orthanc no
            browser. Planos oblíquos arbitrários e DICOM SEG IOD completo ficam como evolução.
          </div>
          <div className="pro3d-note">
            Protótipo de visualização — não é dispositivo médico certificado. Não altera pixels
            originais do exame.
          </div>
        </aside>
      </div>
    </div>
  )
}
