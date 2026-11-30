import { useEffect, useRef, useState } from 'react'
import {
  angleDeg,
  canvasToImage,
  cobbAngleDeg,
  distanceMm,
  drawMeasurements,
  ellipseAreaMm2,
  polylineLengthMm,
  rectAreaMm2,
  renderFrame,
  roiStatsInRect,
  sampleHu,
} from '../lib/render'
import type { DicomFrame, Measurement, Tool, ViewportState } from '../lib/types'

interface Props {
  frame: DicomFrame
  viewport: ViewportState
  tool: Tool
  active: boolean
  measurements: Measurement[]
  showAnnotations: boolean
  crosshair?: { x: number; y: number } | null
  onCrosshair?: (p: { x: number; y: number } | null) => void
  /** MPR reference lines in normalized image coords (0–1) */
  refLines?: { v?: number; h?: number } | null
  overlay: {
    patientName: string
    patientId: string
    sex: string
    age: string
    studyDesc: string
    seriesDesc: string
    modality: string
    date: string
    institution: string
    index: number
    total: number
  }
  onActivate: () => void
  onViewportChange: (next: ViewportState) => void
  onMeasurementsChange: (next: Measurement[]) => void
  onScrollFrame: (delta: number) => void
  onContextAction?: (action: string) => void
  labels?: {
    annotatePrompt: string
    items: { id: string; label: string }[]
  }
}

export function Viewport({
  frame,
  viewport,
  tool,
  active,
  measurements,
  showAnnotations,
  crosshair,
  onCrosshair,
  refLines,
  overlay,
  onActivate,
  onViewportChange,
  onMeasurementsChange,
  onScrollFrame,
  onContextAction,
  labels,
}: Props) {
  const ctxItems = labels?.items ?? [
    { id: 'wl', label: 'Window/Level' },
    { id: 'pan', label: 'Pan' },
    { id: 'zoom', label: 'Zoom' },
    { id: 'length', label: 'Measure' },
    { id: 'angle', label: 'Angle' },
    { id: 'probe', label: 'Probe HU' },
    { id: 'reset', label: 'Reset' },
    { id: 'invert', label: 'Invert' },
  ]
  const annotatePrompt = labels?.annotatePrompt ?? 'Annotation text:'
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const draftRef = useRef<Measurement | null>(null)
  /** Live cursor point for rubber-band preview (not yet committed). */
  const hoverRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<{
    mode: 'wl' | 'zoom' | 'pan' | 'rotate' | 'roi'
    x: number
    y: number
    viewport: ViewportState
    startImg?: { x: number; y: number }
  } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [loupe, setLoupe] = useState<{
    cx: number
    cy: number
    imgX: number
    imgY: number
  } | null>(null)

  const paint = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    renderFrame(canvas, frame, viewport)
    const draft = draftRef.current
    const hover = hoverRef.current
    const paintedDraft =
      draft && hover ? { ...draft, points: [...draft.points, hover] } : draft
    drawMeasurements(canvas, frame, viewport, measurements, paintedDraft)

    if (crosshair || tool === 'crosshair' || refLines) {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const dpr = window.devicePixelRatio || 1
        const w = canvas.width
        const h = canvas.height
        const fit = Math.min(w / frame.columns, h / frame.rows)
        const scale = fit * viewport.scale
        const toCanvas = (ix: number, iy: number) => {
          let lx = (ix - frame.columns / 2) * (viewport.hflip ? -scale : scale)
          let ly = (iy - frame.rows / 2) * (viewport.vflip ? -scale : scale)
          const rad = (viewport.rotation * Math.PI) / 180
          const rx = lx * Math.cos(rad) - ly * Math.sin(rad)
          const ry = lx * Math.sin(rad) + ly * Math.cos(rad)
          return {
            x: rx + w / 2 + viewport.translation.x * dpr,
            y: ry + h / 2 + viewport.translation.y * dpr,
          }
        }

        if (refLines) {
          ctx.save()
          ctx.strokeStyle = 'rgba(255, 214, 0, 0.92)'
          ctx.lineWidth = 1.25 * dpr
          ctx.setLineDash([])
          if (refLines.v != null) {
            const x = Math.max(0, Math.min(1, refLines.v)) * (frame.columns - 1)
            const a = toCanvas(x, 0)
            const b = toCanvas(x, frame.rows - 1)
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
          if (refLines.h != null) {
            const y = Math.max(0, Math.min(1, refLines.h)) * (frame.rows - 1)
            const a = toCanvas(0, y)
            const b = toCanvas(frame.columns - 1, y)
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
          ctx.restore()
        }

        const pt = crosshair
        if (pt) {
          const { x: cx, y: cy } = toCanvas(pt.x, pt.y)
          ctx.save()
          ctx.strokeStyle = 'rgba(0, 196, 187, 0.85)'
          ctx.lineWidth = 1 * dpr
          ctx.setLineDash([6 * dpr, 4 * dpr])
          ctx.beginPath()
          ctx.moveTo(0, cy)
          ctx.lineTo(w, cy)
          ctx.moveTo(cx, 0)
          ctx.lineTo(cx, h)
          ctx.stroke()
          ctx.restore()
        }
      }
    }

    if (loupe && tool === 'magnifier') {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const dpr = window.devicePixelRatio || 1
        const r = 56 * dpr
        const zoom = 3
        const src = Math.max(8, Math.floor((r * 2) / zoom / dpr))
        ctx.save()
        ctx.beginPath()
        ctx.arc(loupe.cx, loupe.cy, r, 0, Math.PI * 2)
        ctx.clip()
        ctx.fillStyle = '#05080f'
        ctx.fillRect(loupe.cx - r, loupe.cy - r, r * 2, r * 2)
        const off = document.createElement('canvas')
        off.width = frame.columns
        off.height = frame.rows
        const octx = off.getContext('2d')
        if (octx) {
          // reuse main render by sampling from already painted? Draw raw crop
          renderFrame(off as unknown as HTMLCanvasElement, frame, {
            ...viewport,
            scale: 1,
            translation: { x: 0, y: 0 },
            rotation: 0,
            hflip: false,
            vflip: false,
          })
          // Simpler: draw from frame pixels into loupe
          const sx = Math.max(0, Math.min(frame.columns - src, Math.floor(loupe.imgX - src / 2)))
          const sy = Math.max(0, Math.min(frame.rows - src, Math.floor(loupe.imgY - src / 2)))
          const patch = octx.createImageData(src, src)
          const yMin = viewport.wl.center - viewport.wl.width / 2
          for (let y = 0; y < src; y++) {
            for (let x = 0; x < src; x++) {
              const v = frame.pixels[(sy + y) * frame.columns + (sx + x)]
              let g = ((v - yMin) / viewport.wl.width) * 255
              if (viewport.invert) g = 255 - g
              g = Math.max(0, Math.min(255, g))
              const i = (y * src + x) * 4
              patch.data[i] = g
              patch.data[i + 1] = g
              patch.data[i + 2] = g
              patch.data[i + 3] = 255
            }
          }
          const tmp = document.createElement('canvas')
          tmp.width = src
          tmp.height = src
          tmp.getContext('2d')!.putImageData(patch, 0, 0)
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(tmp, loupe.cx - r, loupe.cy - r, r * 2, r * 2)
        }
        ctx.restore()
        ctx.beginPath()
        ctx.arc(loupe.cx, loupe.cy, r, 0, Math.PI * 2)
        ctx.strokeStyle = '#00c4bb'
        ctx.lineWidth = 2 * dpr
        ctx.stroke()
      }
    }
  }

  const paintRef = useRef(paint)
  paintRef.current = paint

  useEffect(() => {
    paint()
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => paintRef.current())
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  const startDrag = (
    mode: 'wl' | 'zoom' | 'pan' | 'rotate' | 'roi',
    e: React.PointerEvent,
    startImg?: { x: number; y: number },
  ) => {
    dragRef.current = {
      mode,
      x: e.clientX,
      y: e.clientY,
      viewport: {
        ...viewport,
        translation: { ...viewport.translation },
        wl: { ...viewport.wl },
      },
      startImg,
    }
  }

  const finishRoi = (end: { x: number; y: number }, type: 'ellipse' | 'rectangle') => {
    const start = dragRef.current?.startImg
    if (!start) return
    if (Math.hypot(end.x - start.x, end.y - start.y) < 3) return
    const area = type === 'ellipse' ? ellipseAreaMm2(frame, start, end) : rectAreaMm2(frame, start, end)
    const stats = roiStatsInRect(frame, start, end)
    onMeasurementsChange([
      ...measurements,
      {
        id: crypto.randomUUID(),
        type,
        points: [start, end],
        value: `${area.toFixed(1)} mm² · μ ${stats.mean.toFixed(0)} ± ${stats.sd.toFixed(0)} · [${stats.min.toFixed(0)}–${stats.max.toFixed(0)}] HU`,
      },
    ])
    draftRef.current = null
  }

  const finishPolyline = () => {
    const draft = draftRef.current
    if (!draft || draft.type !== 'polyline' || draft.points.length < 2) {
      draftRef.current = null
      hoverRef.current = null
      paint()
      return
    }
    const value = `${polylineLengthMm(frame, draft.points).toFixed(1)} mm`
    onMeasurementsChange([
      ...measurements,
      { id: draft.id, type: 'polyline', points: draft.points, value },
    ])
    draftRef.current = null
    hoverRef.current = null
    paint()
  }

  const onPointerDown = (e: React.PointerEvent) => {
    onActivate()
    setMenu(null)
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(e.pointerId)

    if (e.button === 1) {
      startDrag('pan', e)
      return
    }

    if (e.button === 2) {
      setMenu({ x: e.clientX, y: e.clientY })
      return
    }

    if (e.button !== 0) return

    if (tool === 'crosshair') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      onCrosshair?.(img)
      return
    }

    if (tool === 'magnifier') {
      return
    }

    if (tool === 'probe') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      const hu = sampleHu(frame, img.x, img.y)
      onMeasurementsChange([
        ...measurements,
        {
          id: crypto.randomUUID(),
          type: 'probe',
          points: [img],
          value: hu == null ? undefined : `${hu.toFixed(0)} HU`,
        },
      ])
      return
    }

    if (tool === 'annotate') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      const text = window.prompt(annotatePrompt)
      if (!text) return
      onMeasurementsChange([
        ...measurements,
        { id: crypto.randomUUID(), type: 'text', points: [img], text },
      ])
      return
    }

    if (tool === 'ellipse' || tool === 'rectangle') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      draftRef.current = { id: crypto.randomUUID(), type: tool, points: [img, img] }
      startDrag('roi', e, img)
      paint()
      return
    }

    if (tool === 'length' || tool === 'angle' || tool === 'cobb' || tool === 'polyline') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      // Double-click finishes polyline
      if (tool === 'polyline' && e.detail >= 2) {
        finishPolyline()
        return
      }
      const draft = draftRef.current
      if (!draft || draft.type !== tool) {
        draftRef.current = { id: crypto.randomUUID(), type: tool, points: [img] }
        hoverRef.current = null
        paint()
        return
      }
      const points = [...draft.points, img]
      hoverRef.current = null
      if (tool === 'length' && points.length >= 2) {
        const value = `${distanceMm(frame, points[0], points[1]).toFixed(1)} mm`
        onMeasurementsChange([
          ...measurements,
          { id: draft.id, type: 'length', points: points.slice(0, 2), value },
        ])
        draftRef.current = null
        paint()
        return
      }
      if (tool === 'angle') {
        if (points.length < 3) {
          draftRef.current = { ...draft, points }
          paint()
          return
        }
        const value = `${angleDeg(points[0], points[1], points[2]).toFixed(1)}°`
        onMeasurementsChange([
          ...measurements,
          { id: draft.id, type: 'angle', points: points.slice(0, 3), value },
        ])
        draftRef.current = null
        paint()
        return
      }
      if (tool === 'cobb') {
        if (points.length < 4) {
          draftRef.current = { ...draft, points }
          paint()
          return
        }
        const value = `Cobb ${cobbAngleDeg(points[0], points[1], points[2], points[3]).toFixed(1)}°`
        onMeasurementsChange([
          ...measurements,
          { id: draft.id, type: 'cobb', points: points.slice(0, 4), value },
        ])
        draftRef.current = null
        paint()
        return
      }
      if (tool === 'polyline') {
        draftRef.current = {
          ...draft,
          points,
          value: `${polylineLengthMm(frame, points).toFixed(1)} mm`,
        }
        paint()
        return
      }
    }

    const mode =
      tool === 'zoom' ? 'zoom' : tool === 'pan' ? 'pan' : tool === 'rotate' ? 'rotate' : 'wl'
    startDrag(mode, e)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (tool === 'magnifier') {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        setLoupe({
          cx: (e.clientX - rect.left) * dpr,
          cy: (e.clientY - rect.top) * dpr,
          imgX: img.x,
          imgY: img.y,
        })
      } else {
        setLoupe(null)
      }
      return
    }

    if (tool === 'crosshair' && e.buttons === 1) {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      onCrosshair?.(img)
    }

    if (
      draftRef.current &&
      (tool === 'length' || tool === 'angle' || tool === 'cobb' || tool === 'polyline')
    ) {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        hoverRef.current = img
        const d = draftRef.current
        if (tool === 'polyline') {
          const preview = [...d.points, img]
          draftRef.current = {
            ...d,
            value: `${polylineLengthMm(frame, preview).toFixed(1)} mm`,
          }
        }
        paint()
      }
    }

    const drag = dragRef.current
    if (!drag) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    const accel = e.ctrlKey ? (e.shiftKey ? 4 : 2) : 1

    if (drag.mode === 'roi' && drag.startImg && draftRef.current) {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        draftRef.current = { ...draftRef.current, points: [drag.startImg, img] }
        paint()
      }
      return
    }

    if (drag.mode === 'wl') {
      onViewportChange({
        ...drag.viewport,
        wl: {
          width: Math.max(1, drag.viewport.wl.width + dx * 2 * accel),
          center: drag.viewport.wl.center + dy * accel,
        },
      })
    } else if (drag.mode === 'zoom') {
      onViewportChange({
        ...drag.viewport,
        scale: Math.max(0.2, Math.min(12, drag.viewport.scale * (1 - dy * 0.01 * accel))),
      })
    } else if (drag.mode === 'pan') {
      onViewportChange({
        ...drag.viewport,
        translation: {
          x: drag.viewport.translation.x + dx * accel,
          y: drag.viewport.translation.y + dy * accel,
        },
      })
    } else if (drag.mode === 'rotate') {
      onViewportChange({
        ...drag.viewport,
        rotation: (drag.viewport.rotation + dx * 0.5 * accel + 360) % 360,
      })
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (dragRef.current?.mode === 'roi' && (tool === 'ellipse' || tool === 'rectangle')) {
      const canvas = canvasRef.current
      if (canvas) {
        const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
        if (img) finishRoi(img, tool)
      }
    }
    dragRef.current = null
  }

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    onActivate()
    if (e.ctrlKey || e.metaKey) {
      const factor = e.deltaY > 0 ? 0.9 : 1.1
      onViewportChange({
        ...viewport,
        scale: Math.max(0.2, Math.min(12, viewport.scale * factor)),
      })
      return
    }
    onScrollFrame(e.deltaY > 0 ? 1 : -1)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!active) return
      if (tool === 'polyline' && (e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault()
        if (e.key === 'Enter') finishPolyline()
        else {
          draftRef.current = null
          paint()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className={`viewport ${active ? 'active' : ''}`} onMouseDown={onActivate}>
      <canvas
        ref={canvasRef}
        className="viewport-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          if (tool === 'magnifier') setLoupe(null)
        }}
        onWheel={onWheel}
        onDoubleClick={(e) => {
          if (tool !== 'polyline') return
          e.preventDefault()
          finishPolyline()
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {showAnnotations && (
        <>
          <div className="overlay top-left">
            <div>{overlay.patientName}</div>
            <div>{overlay.patientId}</div>
            <div>
              {overlay.sex} · {overlay.age}
            </div>
          </div>
          <div className="overlay top-right">
            <div>{overlay.institution}</div>
            <div>{overlay.studyDesc}</div>
            <div>{overlay.date}</div>
          </div>
          <div className="overlay bottom-left">
            <div>
              {overlay.modality} · {overlay.seriesDesc}
            </div>
            <div>
              Im. {overlay.index}/{overlay.total}
            </div>
            <div>
              W:{Math.round(viewport.wl.width)} L:{Math.round(viewport.wl.center)}
            </div>
          </div>
          <div className="overlay bottom-right">
            <div>Zoom {(viewport.scale * 100).toFixed(0)}%</div>
            <div>
              {frame.pixelSpacing[0].toFixed(2)}×{frame.pixelSpacing[1].toFixed(2)} mm
            </div>
          </div>
        </>
      )}
      {menu && (
        <div
          className="ctx-menu"
          style={{ left: menu.x, top: menu.y }}
          onMouseLeave={() => setMenu(null)}
        >
          {ctxItems.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => {
                setMenu(null)
                onContextAction?.(id)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
