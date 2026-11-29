import { useEffect, useRef } from 'react'
import {
  angleDeg,
  canvasToImage,
  distanceMm,
  drawMeasurements,
  renderFrame,
  sampleHu,
} from '../lib/render'
import type { DicomFrame, Measurement, Tool, ViewportState } from '../lib/types'

interface Props {
  frame: DicomFrame
  viewport: ViewportState
  tool: Tool
  active: boolean
  measurements: Measurement[]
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
}

export function Viewport({
  frame,
  viewport,
  tool,
  active,
  measurements,
  overlay,
  onActivate,
  onViewportChange,
  onMeasurementsChange,
  onScrollFrame,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const draftRef = useRef<Measurement | null>(null)
  const dragRef = useRef<{
    mode: 'wl' | 'zoom' | 'pan' | 'draw'
    x: number
    y: number
    viewport: ViewportState
  } | null>(null)

  const paint = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    renderFrame(canvas, frame, viewport)
    drawMeasurements(canvas, frame, viewport, measurements, draftRef.current)
  }

  useEffect(() => {
    paint()
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ro = new ResizeObserver(() => paint())
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    onActivate()
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(e.pointerId)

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
      const text = window.prompt('Texto da anotação:')
      if (!text) return
      onMeasurementsChange([
        ...measurements,
        { id: crypto.randomUUID(), type: 'text', points: [img], text },
      ])
      return
    }

    if (tool === 'length' || tool === 'angle') {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (!img) return
      const draft = draftRef.current
      if (!draft || draft.type !== tool) {
        draftRef.current = {
          id: crypto.randomUUID(),
          type: tool,
          points: [img],
        }
        paint()
        return
      }
      const points = [...draft.points, img]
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
    }

    const mode = tool === 'zoom' ? 'zoom' : tool === 'pan' ? 'pan' : 'wl'
    dragRef.current = {
      mode,
      x: e.clientX,
      y: e.clientY,
      viewport: { ...viewport, translation: { ...viewport.translation }, wl: { ...viewport.wl } },
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (draftRef.current && (tool === 'length' || tool === 'angle')) {
      const img = canvasToImage(canvas, frame, viewport, e.clientX, e.clientY)
      if (img) {
        const d = draftRef.current
        draftRef.current = {
          ...d,
          points: [...d.points.slice(0, Math.max(1, d.points.length)), img],
        }
        paint()
      }
    }

    const drag = dragRef.current
    if (!drag) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (drag.mode === 'wl') {
      onViewportChange({
        ...drag.viewport,
        wl: {
          width: Math.max(1, drag.viewport.wl.width + dx * 2),
          center: drag.viewport.wl.center + dy,
        },
      })
    } else if (drag.mode === 'zoom') {
      onViewportChange({
        ...drag.viewport,
        scale: Math.max(0.2, Math.min(12, drag.viewport.scale * (1 - dy * 0.01))),
      })
    } else if (drag.mode === 'pan') {
      onViewportChange({
        ...drag.viewport,
        translation: {
          x: drag.viewport.translation.x + dx,
          y: drag.viewport.translation.y + dy,
        },
      })
    }
  }

  const onPointerUp = () => {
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

  return (
    <div
      className={`viewport ${active ? 'active' : ''}`}
      onMouseDown={onActivate}
    >
      <canvas
        ref={canvasRef}
        className="viewport-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      />
      <div className="overlay top-left">
        <div>{overlay.patientName}</div>
        <div>{overlay.patientId}</div>
        <div>
          {overlay.sex} {overlay.age}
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
          Imagem {overlay.index}/{overlay.total}
        </div>
        <div>
          WW {Math.round(viewport.wl.width)} / WL {Math.round(viewport.wl.center)}
        </div>
      </div>
      <div className="overlay bottom-right">
        <div>Zoom {(viewport.scale * 100).toFixed(0)}%</div>
        <div>
          Esp. {frame.pixelSpacing[0].toFixed(2)}×{frame.pixelSpacing[1].toFixed(2)} mm
        </div>
      </div>
    </div>
  )
}
