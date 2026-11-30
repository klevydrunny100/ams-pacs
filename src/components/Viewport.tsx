import { useEffect, useRef, useState } from 'react'
import {
  angleDeg,
  canvasToImage,
  cobbAngleDeg,
  constrainAxis,
  ctrRatio,
  distanceMm,
  drawMeasurements,
  drawViewportRulers,
  ellipseAreaMm2,
  formatRoiStats,
  heightDiff,
  polylineLengthMm,
  polygonAreaMm2,
  rectAreaMm2,
  renderFrame,
  roiStatsInPolygon,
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
  showMeasures?: boolean
  showRulers?: boolean
  crosshair?: { x: number; y: number } | null
  onCrosshair?: (p: { x: number; y: number } | null) => void
  /** MPR reference lines in normalized image coords (0–1) */
  refLines?: { v?: number; h?: number } | null
  /** Apply calibrated spacing to a frame (mm per pixel row/col). */
  onCalibrate?: (spacing: [number, number]) => void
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
    calibratePrompt?: string
    items: { id: string; label: string }[]
  }
}

const CLICK_TOOLS: Tool[] = [
  'length',
  'angle',
  'cobb',
  'polyline',
  'polygon',
  'ctr',
  'height',
  'hline',
  'calibrate',
  'arrow',
]

export function Viewport({
  frame,
  viewport,
  tool,
  active,
  measurements,
  showAnnotations,
  showMeasures = true,
  showRulers = true,
  crosshair,
  onCrosshair,
  refLines,
  onCalibrate,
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
  const calibratePrompt = labels?.calibratePrompt ?? 'Known length (mm):'
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const draftRef = useRef<Measurement | null>(null)
  const hoverRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<{
    mode: 'wl' | 'zoom' | 'pan' | 'rotate' | 'roi' | 'pencil' | 'arrow'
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
  const [liveHu, setLiveHu] = useState<{
    x: number
    y: number
    hu: number
    screenX: number
    screenY: number
  } | null>(null)

  const visibleMeasures = showMeasures
    ? measurements
    : measurements.filter((m) => m.type === 'mask')

  const paint = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    renderFrame(canvas, frame, viewport)
    const draft = draftRef.current
    const hover = hoverRef.current
    const paintedDraft =
      draft && hover && draft.type !== 'pencil'
        ? { ...draft, points: [...draft.points, hover] }
        : draft
    drawMeasurements(canvas, frame, viewport, visibleMeasures, paintedDraft)
    if (showRulers) drawViewportRulers(canvas, frame, viewport)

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
    mode: 'wl' | 'zoom' | 'pan' | 'rotate' | 'roi' | 'pencil' | 'arrow',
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

  const finishRoi = (
    end: { x: number; y: number },
    type: 'ellipse' | 'rectangle' | 'mask',
  ) => {
    const start = dragRef.current?.startImg
    if (!start) return
    if (Math.hypot(end.x - start.x, end.y - start.y) < 3) return
    if (type === 'mask') {
      onMeasurementsChange([
        ...measurements.filter((m) => m.type !== 'mask'),
        { id: crypto.randomUUID(), type: 'mask', points: [start, end] },
      ])
      draftRef.current = null
      return
    }
    const area = type === 'ellipse' ? ellipseAreaMm2(frame, start, end) : rectAreaMm2(frame, start, end)
    const stats = roiStatsInRect(frame, start, end)
    onMeasurementsChange([
      ...measurements,
      {
        id: crypto.randomUUID(),
        type,
        points: [start, end],
        value: `${area.toFixed(1)} mm² · ${formatRoiStats(stats)}`,
      },
    ])
    draftRef.current = null
  }

  const finishPolylineLike = (kind: 'polyline' | 'polygon') => {
    const draft = draftRef.current
    if (!draft || draft.type !== kind || draft.points.length < (kind === 'polygon' ? 3 : 2)) {
      draftRef.current = null
      hoverRef.current = null
      paint()
      return
    }
    if (kind === 'polyline') {
      const value = `${polylineLengthMm(frame, draft.points).toFixed(1)} mm`
      onMeasurementsChange([
        ...measurements,
        { id: draft.id, type: 'polyline', points: draft.points, value },
      ])
    } else {
      const area = polygonAreaMm2(frame, draft.points)
      const stats = roiStatsInPolygon(frame, draft.points)
      const peri = polylineLengthMm(frame, [...draft.points, draft.points[0]])
      onMeasurementsChange([
        ...measurements,
        {
          id: draft.id,
          type: 'polygon',
          points: draft.points,
          value: `${area.toFixed(1)} mm² · peri ${peri.toFixed(1)} mm · ${formatRoiStats(stats)}`,
        },
      ])
    }
    draftRef.current = null
    hoverRef.current = null
    paint()
  }

  const mapPoint = (
    canvas: HTMLCanvasElement,
    e: React.PointerEvent,
    origin?: { x: number; y: number },
  ) => {
    let img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
    if (!img) return null
    if (e.altKey && origin) img = constrainAxis(origin, img)
    if (
      (tool === 'hline' || tool === 'ctr' || tool === 'calibrate') &&
      origin &&
      (tool === 'hline' || e.altKey || tool === 'ctr')
    ) {
      // CTR / horizontal prefer horizontal segments
      if (tool === 'hline' || tool === 'ctr') img = { x: img.x, y: origin.y }
    }
    return img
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

    if (tool === 'magnifier' || tool === 'intensity') return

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

    if (tool === 'ellipse' || tool === 'rectangle' || tool === 'mask') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      draftRef.current = { id: crypto.randomUUID(), type: tool, points: [img, img] }
      startDrag('roi', e, img)
      paint()
      return
    }

    if (tool === 'pencil') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      draftRef.current = { id: crypto.randomUUID(), type: 'pencil', points: [img] }
      startDrag('pencil', e, img)
      paint()
      return
    }

    if (tool === 'arrow') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      draftRef.current = { id: crypto.randomUUID(), type: 'arrow', points: [img, img] }
      startDrag('arrow', e, img)
      paint()
      return
    }

    if (CLICK_TOOLS.includes(tool)) {
      const draft = draftRef.current
      const origin = draft && draft.type === tool ? draft.points[draft.points.length - 1] : undefined
      const img = mapPoint(canvas, e, origin)
      if (!img) return

      if ((tool === 'polyline' || tool === 'polygon') && e.detail >= 2) {
        finishPolylineLike(tool)
        return
      }

      if (!draft || draft.type !== tool) {
        draftRef.current = { id: crypto.randomUUID(), type: tool as Measurement['type'], points: [img] }
        hoverRef.current = null
        paint()
        return
      }

      let tip = img
      if (e.altKey || tool === 'hline' || tool === 'ctr') {
        tip = mapPoint(canvas, e, draft.points[0]) || img
      }
      const points = [...draft.points, tip]
      hoverRef.current = null

      if (tool === 'length' && points.length >= 2) {
        const pts = e.altKey ? [points[0], constrainAxis(points[0], points[1])] : points.slice(0, 2)
        const value = `${distanceMm(frame, pts[0], pts[1]).toFixed(1)} mm`
        onMeasurementsChange([...measurements, { id: draft.id, type: 'length', points: pts, value }])
        draftRef.current = null
        paint()
        return
      }

      if (tool === 'hline' && points.length >= 2) {
        const pts = [points[0], { x: points[1].x, y: points[0].y }]
        const value = `${distanceMm(frame, pts[0], pts[1]).toFixed(1)} mm`
        onMeasurementsChange([...measurements, { id: draft.id, type: 'hline', points: pts, value }])
        draftRef.current = null
        paint()
        return
      }

      if (tool === 'height' && points.length >= 2) {
        const h = heightDiff(frame, points[0], points[1])
        const value = `ΔH ${h.vertMm.toFixed(1)} mm · ${h.angle.toFixed(1)}°`
        onMeasurementsChange([
          ...measurements,
          { id: draft.id, type: 'height', points: points.slice(0, 2), value },
        ])
        draftRef.current = null
        paint()
        return
      }

      if (tool === 'calibrate' && points.length >= 2) {
        const px = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)
        const known = Number(window.prompt(calibratePrompt, '100'))
        if (px > 0 && Number.isFinite(known) && known > 0) {
          const mmPerPx = known / px
          onCalibrate?.([mmPerPx, mmPerPx])
          onMeasurementsChange([
            ...measurements,
            {
              id: draft.id,
              type: 'calibrate',
              points: points.slice(0, 2),
              value: `Cal ${known.toFixed(1)} mm`,
            },
          ])
        }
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

      if (tool === 'ctr') {
        // force horizontal pairs
        if (points.length === 2) {
          points[1] = { x: points[1].x, y: points[0].y }
        }
        if (points.length === 4) {
          points[3] = { x: points[3].x, y: points[2].y }
        }
        if (points.length < 4) {
          draftRef.current = { ...draft, points }
          paint()
          return
        }
        const c = ctrRatio(frame, points[0], points[1], points[2], points[3])
        const value = `CTR ${(c.ratio * 100).toFixed(1)}% · ♥ ${c.heart.toFixed(0)} / ✚ ${c.thorax.toFixed(0)} mm`
        onMeasurementsChange([
          ...measurements,
          { id: draft.id, type: 'ctr', points: points.slice(0, 4), value },
        ])
        draftRef.current = null
        paint()
        return
      }

      if (tool === 'polyline' || tool === 'polygon') {
        draftRef.current = {
          ...draft,
          points,
          value:
            tool === 'polyline'
              ? `${polylineLengthMm(frame, points).toFixed(1)} mm`
              : `${polygonAreaMm2(frame, points).toFixed(1)} mm²`,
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

    if (tool === 'intensity' || tool === 'probe') {
      const rect = canvas.getBoundingClientRect()
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        const hu = sampleHu(frame, img.x, img.y)
        if (hu != null) {
          setLiveHu({
            x: img.x,
            y: img.y,
            hu,
            screenX: e.clientX - rect.left,
            screenY: e.clientY - rect.top,
          })
        } else setLiveHu(null)
      } else setLiveHu(null)
      if (tool === 'intensity') return
    } else if (liveHu) {
      setLiveHu(null)
    }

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

    if (draftRef.current && CLICK_TOOLS.includes(tool)) {
      const origin = draftRef.current.points[0]
      const img = mapPoint(canvas, e, origin)
      if (img) {
        hoverRef.current = img
        const d = draftRef.current
        if (tool === 'polyline') {
          draftRef.current = {
            ...d,
            value: `${polylineLengthMm(frame, [...d.points, img]).toFixed(1)} mm`,
          }
        } else if (tool === 'polygon') {
          draftRef.current = {
            ...d,
            value: `${polygonAreaMm2(frame, [...d.points, img]).toFixed(1)} mm²`,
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

    if (drag.mode === 'pencil' && draftRef.current) {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        const pts = draftRef.current.points
        const last = pts[pts.length - 1]
        if (!last || Math.hypot(img.x - last.x, img.y - last.y) > 1.5) {
          draftRef.current = { ...draftRef.current, points: [...pts, img] }
          paint()
        }
      }
      return
    }

    if (drag.mode === 'arrow' && drag.startImg && draftRef.current) {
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
    const canvas = canvasRef.current
    if (dragRef.current?.mode === 'roi' && (tool === 'ellipse' || tool === 'rectangle' || tool === 'mask')) {
      if (canvas) {
        const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
        if (img) finishRoi(img, tool)
      }
    }
    if (dragRef.current?.mode === 'pencil' && draftRef.current?.type === 'pencil') {
      const pts = draftRef.current.points
      if (pts.length >= 2) {
        onMeasurementsChange([
          ...measurements,
          { id: draftRef.current.id, type: 'pencil', points: pts },
        ])
      }
      draftRef.current = null
      paint()
    }
    if (dragRef.current?.mode === 'arrow' && draftRef.current?.type === 'arrow') {
      const pts = draftRef.current.points
      if (pts.length >= 2 && Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) > 3) {
        const text = window.prompt(annotatePrompt) || undefined
        onMeasurementsChange([
          ...measurements,
          { id: draftRef.current.id, type: 'arrow', points: pts.slice(0, 2), text },
        ])
      }
      draftRef.current = null
      paint()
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
      if ((tool === 'polyline' || tool === 'polygon') && (e.key === 'Enter' || e.key === 'Escape')) {
        e.preventDefault()
        if (e.key === 'Enter') finishPolylineLike(tool)
        else {
          draftRef.current = null
          hoverRef.current = null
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
          if (tool === 'intensity') setLiveHu(null)
        }}
        onWheel={onWheel}
        onDoubleClick={(e) => {
          if (tool !== 'polyline' && tool !== 'polygon') return
          e.preventDefault()
          finishPolylineLike(tool)
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {liveHu && (tool === 'intensity' || tool === 'probe') && (
        <div
          className="hu-live"
          style={{ left: liveHu.screenX + 12, top: liveHu.screenY + 12 }}
        >
          {liveHu.hu.toFixed(0)} HU · ({liveHu.x.toFixed(0)}, {liveHu.y.toFixed(0)})
        </div>
      )}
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
