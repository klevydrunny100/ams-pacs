import type { DicomFrame, Measurement, ViewportState } from './types'

const lutCache = new Map<string, Uint8ClampedArray>()

function getLut(width: number, center: number, invert: boolean) {
  const key = `${width}|${center}|${invert ? 1 : 0}`
  const cached = lutCache.get(key)
  if (cached) return cached

  const lut = new Uint8ClampedArray(65536)
  const yMin = center - width / 2
  const yMax = center + width / 2
  for (let i = 0; i < 65536; i++) {
    const hu = i - 32768
    let g: number
    if (hu <= yMin) g = 0
    else if (hu >= yMax) g = 255
    else g = ((hu - yMin) / width) * 255
    if (invert) g = 255 - g
    lut[i] = g
  }
  if (lutCache.size > 40) lutCache.clear()
  lutCache.set(key, lut)
  return lut
}

export function renderFrame(
  canvas: HTMLCanvasElement,
  frame: DicomFrame,
  viewport: ViewportState,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = window.devicePixelRatio || 1
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  const w = Math.max(1, Math.floor(cssW * dpr))
  const h = Math.max(1, Math.floor(cssH * dpr))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#05080f'
  ctx.fillRect(0, 0, w, h)

  const off = document.createElement('canvas')
  off.width = frame.columns
  off.height = frame.rows
  const octx = off.getContext('2d')
  if (!octx) return
  const img = octx.createImageData(frame.columns, frame.rows)
  const lut = getLut(viewport.wl.width, viewport.wl.center, viewport.invert)
  const data = img.data
  const px = frame.pixels
  for (let i = 0; i < px.length; i++) {
    const idx = Math.max(0, Math.min(65535, Math.round(px[i]) + 32768))
    const g = lut[idx]
    const o = i * 4
    data[o] = g
    data[o + 1] = g
    data[o + 2] = g
    data[o + 3] = 255
  }
  octx.putImageData(img, 0, 0)

  const fit = Math.min(w / frame.columns, h / frame.rows)
  const scale = fit * viewport.scale
  ctx.save()
  ctx.translate(w / 2 + viewport.translation.x * dpr, h / 2 + viewport.translation.y * dpr)
  ctx.rotate((viewport.rotation * Math.PI) / 180)
  ctx.scale(viewport.hflip ? -scale : scale, viewport.vflip ? -scale : scale)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(off, -frame.columns / 2, -frame.rows / 2)
  ctx.restore()
}

export function canvasToImage(
  canvas: HTMLCanvasElement,
  frame: DicomFrame,
  viewport: ViewportState,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const w = canvas.width
  const h = canvas.height
  const x = (clientX - rect.left) * dpr
  const y = (clientY - rect.top) * dpr

  const fit = Math.min(w / frame.columns, h / frame.rows)
  const scale = fit * viewport.scale
  let lx = x - (w / 2 + viewport.translation.x * dpr)
  let ly = y - (h / 2 + viewport.translation.y * dpr)

  const rad = (-viewport.rotation * Math.PI) / 180
  const rx = lx * Math.cos(rad) - ly * Math.sin(rad)
  const ry = lx * Math.sin(rad) + ly * Math.cos(rad)
  lx = rx / (viewport.hflip ? -scale : scale)
  ly = ry / (viewport.vflip ? -scale : scale)

  const ix = lx + frame.columns / 2
  const iy = ly + frame.rows / 2
  if (ix < 0 || iy < 0 || ix >= frame.columns || iy >= frame.rows) return null
  return { x: ix, y: iy }
}

export function sampleHu(frame: DicomFrame, x: number, y: number) {
  const c = Math.floor(x)
  const r = Math.floor(y)
  if (c < 0 || r < 0 || c >= frame.columns || r >= frame.rows) return null
  return frame.pixels[r * frame.columns + c]
}

export function distanceMm(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const dx = (b.x - a.x) * frame.pixelSpacing[1]
  const dy = (b.y - a.y) * frame.pixelSpacing[0]
  return Math.hypot(dx, dy)
}

export function angleDeg(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
) {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const dot = v1x * v2x + v1y * v2y
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)
  if (n === 0) return 0
  return (Math.acos(Math.min(1, Math.max(-1, dot / n))) * 180) / Math.PI
}

export function rectAreaMm2(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const w = Math.abs(b.x - a.x) * frame.pixelSpacing[1]
  const h = Math.abs(b.y - a.y) * frame.pixelSpacing[0]
  return w * h
}

export function ellipseAreaMm2(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  return rectAreaMm2(frame, a, b) * Math.PI * 0.25
}

export function meanHuInRect(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const stats = roiStatsInRect(frame, a, b)
  return stats.mean
}

/** MedDream-like ROI stats: mean, SD, min, max, sum */
export function roiStatsInRect(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x)))
  const x1 = Math.min(frame.columns - 1, Math.ceil(Math.max(a.x, b.x)))
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y)))
  const y1 = Math.min(frame.rows - 1, Math.ceil(Math.max(a.y, b.y)))
  let sum = 0
  let n = 0
  let min = Infinity
  let max = -Infinity
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const v = frame.pixels[y * frame.columns + x]
      sum += v
      n++
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  const mean = n ? sum / n : 0
  let varSum = 0
  if (n > 1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = frame.pixels[y * frame.columns + x] - mean
        varSum += d * d
      }
    }
  }
  const sd = n > 1 ? Math.sqrt(varSum / (n - 1)) : 0
  return {
    mean,
    sd,
    min: n ? min : 0,
    max: n ? max : 0,
    sum,
    n,
  }
}

/** Angle between two line segments (Cobb). Points: A-B and C-D. */
export function cobbAngleDeg(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  d: { x: number; y: number },
) {
  const v1x = b.x - a.x
  const v1y = b.y - a.y
  const v2x = d.x - c.x
  const v2y = d.y - c.y
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y)
  if (n === 0) return 0
  let deg = (Math.acos(Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / n))) * 180) / Math.PI
  if (deg > 90) deg = 180 - deg
  return deg
}

export function polylineLengthMm(frame: DicomFrame, points: { x: number; y: number }[]) {
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += distanceMm(frame, points[i - 1], points[i])
  }
  return total
}

/** Shoelace polygon area in mm² (row/col spacing). */
export function polygonAreaMm2(frame: DicomFrame, points: { x: number; y: number }[]) {
  if (points.length < 3) return 0
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    sum += a.x * b.y - b.x * a.y
  }
  const pxArea = Math.abs(sum) * 0.5
  return pxArea * frame.pixelSpacing[0] * frame.pixelSpacing[1]
}

function pointInPolygon(x: number, y: number, points: { x: number; y: number }[]) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x
    const yi = points[i].y
    const xj = points[j].x
    const yj = points[j].y
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function roiStatsInPolygon(frame: DicomFrame, points: { x: number; y: number }[]) {
  if (points.length < 3) {
    return { mean: 0, sd: 0, min: 0, max: 0, sum: 0, n: 0 }
  }
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  const x0 = Math.max(0, Math.floor(minX))
  const x1 = Math.min(frame.columns - 1, Math.ceil(maxX))
  const y0 = Math.max(0, Math.floor(minY))
  const y1 = Math.min(frame.rows - 1, Math.ceil(maxY))
  let sum = 0
  let n = 0
  let min = Infinity
  let max = -Infinity
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!pointInPolygon(x + 0.5, y + 0.5, points)) continue
      const v = frame.pixels[y * frame.columns + x]
      sum += v
      n++
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  const mean = n ? sum / n : 0
  let varSum = 0
  if (n > 1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!pointInPolygon(x + 0.5, y + 0.5, points)) continue
        const d = frame.pixels[y * frame.columns + x] - mean
        varSum += d * d
      }
    }
  }
  return {
    mean,
    sd: n > 1 ? Math.sqrt(varSum / (n - 1)) : 0,
    min: n ? min : 0,
    max: n ? max : 0,
    sum,
    n,
  }
}

export function formatRoiStats(stats: {
  mean: number
  sd: number
  min: number
  max: number
}) {
  return `μ ${stats.mean.toFixed(0)} ± ${stats.sd.toFixed(0)} · [${stats.min.toFixed(0)}–${stats.max.toFixed(0)}] HU`
}

/** Height difference: vertical mm + angle from horizontal. */
export function heightDiff(
  frame: DicomFrame,
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const vertMm = Math.abs(b.y - a.y) * frame.pixelSpacing[0]
  const hyp = distanceMm(frame, a, b)
  const angle = hyp > 0 ? (Math.asin(Math.min(1, vertMm / hyp)) * 180) / Math.PI : 0
  return { vertMm, angle }
}

/** CTR = cardiac / thoracic horizontal diameters. Points: heart L, heart R, thorax L, thorax R. */
export function ctrRatio(
  frame: DicomFrame,
  heartL: { x: number; y: number },
  heartR: { x: number; y: number },
  thoraxL: { x: number; y: number },
  thoraxR: { x: number; y: number },
) {
  const heart = Math.abs(heartR.x - heartL.x) * frame.pixelSpacing[1]
  const thorax = Math.abs(thoraxR.x - thoraxL.x) * frame.pixelSpacing[1]
  const ratio = thorax > 0 ? heart / thorax : 0
  return { heart, thorax, ratio }
}

/** Constrain a point to horizontal or vertical from origin (ALT). */
export function constrainAxis(
  origin: { x: number; y: number },
  tip: { x: number; y: number },
) {
  if (Math.abs(tip.x - origin.x) >= Math.abs(tip.y - origin.y)) {
    return { x: tip.x, y: origin.y }
  }
  return { x: origin.x, y: tip.y }
}

export function drawViewportRulers(
  canvas: HTMLCanvasElement,
  frame: DicomFrame,
  viewport: ViewportState,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  const w = canvas.width
  const h = canvas.height
  const fit = Math.min(w / frame.columns, h / frame.rows)
  const scale = fit * viewport.scale
  const mmPerPxCol = frame.pixelSpacing[1]
  const mmPerPxRow = frame.pixelSpacing[0]
  if (!mmPerPxCol || !mmPerPxRow) return

  const nice = (mm: number) => {
    const steps = [1, 2, 5, 10, 20, 50, 100, 200]
    for (const s of steps) if (s >= mm * 0.6) return s
    return 100
  }

  const hMmVisible = (w / scale) * mmPerPxCol
  const vMmVisible = (h / scale) * mmPerPxRow
  const hStep = nice(hMmVisible / 8)
  const vStep = nice(vMmVisible / 8)
  const hPx = (hStep / mmPerPxCol) * scale
  const vPx = (vStep / mmPerPxRow) * scale

  ctx.save()
  ctx.strokeStyle = 'rgba(232,255,252,0.55)'
  ctx.fillStyle = 'rgba(232,255,252,0.85)'
  ctx.lineWidth = 1 * dpr
  ctx.font = `${10 * dpr}px "IBM Plex Mono", monospace`
  ctx.shadowColor = 'rgba(0,0,0,0.9)'
  ctx.shadowBlur = 4 * dpr

  // bottom ruler
  const by = h - 14 * dpr
  ctx.beginPath()
  ctx.moveTo(24 * dpr, by)
  ctx.lineTo(w - 12 * dpr, by)
  ctx.stroke()
  for (let i = 0; i * hPx < w - 40 * dpr; i++) {
    const x = 24 * dpr + i * hPx
    ctx.beginPath()
    ctx.moveTo(x, by - 5 * dpr)
    ctx.lineTo(x, by + 5 * dpr)
    ctx.stroke()
    if (i > 0) ctx.fillText(`${i * hStep}`, x + 2 * dpr, by - 7 * dpr)
  }
  ctx.fillText('mm', w - 28 * dpr, by - 7 * dpr)

  // left ruler
  const lx = 14 * dpr
  ctx.beginPath()
  ctx.moveTo(lx, 12 * dpr)
  ctx.lineTo(lx, h - 24 * dpr)
  ctx.stroke()
  for (let i = 0; i * vPx < h - 40 * dpr; i++) {
    const y = 12 * dpr + i * vPx
    ctx.beginPath()
    ctx.moveTo(lx - 5 * dpr, y)
    ctx.lineTo(lx + 5 * dpr, y)
    ctx.stroke()
    if (i > 0) ctx.fillText(`${i * vStep}`, lx + 7 * dpr, y + 3 * dpr)
  }
  ctx.restore()
}

export function buildHistogram(frame: DicomFrame, bins = 64) {
  const hist = new Array(bins).fill(0)
  const min = frame.min
  const max = frame.max === frame.min ? frame.min + 1 : frame.max
  for (let i = 0; i < frame.pixels.length; i++) {
    const t = (frame.pixels[i] - min) / (max - min)
    const b = Math.max(0, Math.min(bins - 1, Math.floor(t * bins)))
    hist[b]++
  }
  return { hist, min, max }
}

export function drawMeasurements(
  canvas: HTMLCanvasElement,
  frame: DicomFrame,
  viewport: ViewportState,
  measurements: Measurement[],
  draft?: Measurement | null,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  const w = canvas.width
  const h = canvas.height
  const fit = Math.min(w / frame.columns, h / frame.rows)
  const scale = fit * viewport.scale

  const toCanvas = (p: { x: number; y: number }) => {
    let lx = p.x - frame.columns / 2
    let ly = p.y - frame.rows / 2
    lx *= viewport.hflip ? -scale : scale
    ly *= viewport.vflip ? -scale : scale
    const rad = (viewport.rotation * Math.PI) / 180
    const rx = lx * Math.cos(rad) - ly * Math.sin(rad)
    const ry = lx * Math.sin(rad) + ly * Math.cos(rad)
    return {
      x: rx + w / 2 + viewport.translation.x * dpr,
      y: ry + h / 2 + viewport.translation.y * dpr,
    }
  }

  const all = draft ? [...measurements, draft] : measurements
  ctx.save()
  ctx.lineWidth = 1.75 * dpr
  ctx.font = `${12 * dpr}px "IBM Plex Mono", monospace`
  for (const m of all) {
    ctx.strokeStyle = '#00c4bb'
    ctx.fillStyle = '#e8fffc'
    ctx.shadowColor = 'rgba(0,0,0,0.95)'
    ctx.shadowBlur = 8 * dpr
    ctx.lineJoin = 'round'
    if (m.type === 'probe' && m.points[0]) {
      const p = toCanvas(m.points[0])
      ctx.beginPath()
      ctx.arc(p.x, p.y, 4 * dpr, 0, Math.PI * 2)
      ctx.stroke()
      if (m.value) ctx.fillText(m.value, p.x + 8 * dpr, p.y - 8 * dpr)
    }
    if (m.type === 'length' && m.points.length >= 1) {
      const a = toCanvas(m.points[0])
      const b = toCanvas(m.points[m.points.length - 1] || m.points[0])
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
      ;[a, b].forEach((p) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
        ctx.fill()
      })
      if (m.value) {
        ctx.fillText(m.value, (a.x + b.x) / 2 + 6 * dpr, (a.y + b.y) / 2 - 6 * dpr)
      }
    }
    if (m.type === 'angle' && m.points.length >= 2) {
      const pts = m.points.map(toCanvas)
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
      ctx.stroke()
      pts.forEach((p) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
        ctx.fill()
      })
      if (m.value && pts[1]) ctx.fillText(m.value, pts[1].x + 8 * dpr, pts[1].y - 8 * dpr)
    }
    if (m.type === 'cobb' && m.points.length >= 2) {
      const pts = m.points.map(toCanvas)
      // first line
      if (pts[0] && pts[1]) {
        ctx.beginPath()
        ctx.moveTo(pts[0].x, pts[0].y)
        ctx.lineTo(pts[1].x, pts[1].y)
        ctx.stroke()
      }
      // second line
      if (pts[2]) {
        ctx.beginPath()
        ctx.moveTo(pts[2].x, pts[2].y)
        ctx.lineTo((pts[3] || pts[2]).x, (pts[3] || pts[2]).y)
        ctx.stroke()
      }
      pts.forEach((p) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
        ctx.fill()
      })
      if (m.value && pts[1]) {
        const mid = pts[3]
          ? { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 }
          : pts[1]
        ctx.fillText(m.value, mid.x + 8 * dpr, mid.y - 8 * dpr)
      }
    }
    if ((m.type === 'polyline' || m.type === 'polygon' || m.type === 'pencil') && m.points.length >= 1) {
      const pts = m.points.map(toCanvas)
      ctx.beginPath()
      ctx.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
      if (m.type === 'polygon' && pts.length >= 3) ctx.closePath()
      ctx.stroke()
      if (m.type !== 'pencil') {
        pts.forEach((p) => {
          ctx.beginPath()
          ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
          ctx.fill()
        })
      }
      if (m.value && pts.length) {
        const last = pts[pts.length - 1]
        ctx.fillText(m.value, last.x + 8 * dpr, last.y - 8 * dpr)
      }
    }
    if (m.type === 'arrow' && m.points.length >= 1) {
      const a = toCanvas(m.points[0])
      const b = toCanvas(m.points[m.points.length - 1] || m.points[0])
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      const head = 10 * dpr
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(b.x, b.y)
      ctx.lineTo(b.x - head * Math.cos(ang - 0.4), b.y - head * Math.sin(ang - 0.4))
      ctx.lineTo(b.x - head * Math.cos(ang + 0.4), b.y - head * Math.sin(ang + 0.4))
      ctx.closePath()
      ctx.fill()
      if (m.text) ctx.fillText(m.text, b.x + 8 * dpr, b.y - 8 * dpr)
    }
    if ((m.type === 'ctr' || m.type === 'height' || m.type === 'hline' || m.type === 'calibrate') && m.points.length >= 1) {
      const pts = m.points.map(toCanvas)
      if (m.type === 'ctr') {
        if (pts[0] && pts[1]) {
          ctx.beginPath()
          ctx.moveTo(pts[0].x, pts[0].y)
          ctx.lineTo(pts[1].x, pts[1].y)
          ctx.stroke()
        }
        if (pts[2]) {
          ctx.beginPath()
          ctx.moveTo(pts[2].x, pts[2].y)
          ctx.lineTo((pts[3] || pts[2]).x, (pts[3] || pts[2]).y)
          ctx.stroke()
        }
      } else {
        ctx.beginPath()
        ctx.moveTo(pts[0].x, pts[0].y)
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
        ctx.stroke()
      }
      pts.forEach((p) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2)
        ctx.fill()
      })
      if (m.value && pts[0]) {
        const labelAt = pts[Math.min(1, pts.length - 1)]
        ctx.fillText(m.value, labelAt.x + 8 * dpr, labelAt.y - 8 * dpr)
      }
    }
    if (m.type === 'mask' && m.points.length >= 2) {
      const a = toCanvas(m.points[0])
      const b = toCanvas(m.points[m.points.length - 1])
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      const rw = Math.abs(b.x - a.x)
      const rh = Math.abs(b.y - a.y)
      ctx.save()
      ctx.shadowBlur = 0
      ctx.fillStyle = 'rgba(0,0,0,0.92)'
      ctx.fillRect(x, y, rw, rh)
      ctx.strokeStyle = '#666'
      ctx.strokeRect(x, y, rw, rh)
      ctx.restore()
    }
    if (m.type === 'text' && m.points[0] && m.text) {
      const p = toCanvas(m.points[0])
      ctx.fillText(m.text, p.x, p.y)
    }
    if ((m.type === 'ellipse' || m.type === 'rectangle') && m.points.length >= 2) {
      const a = toCanvas(m.points[0])
      const b = toCanvas(m.points[m.points.length - 1])
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      const rw = Math.abs(b.x - a.x)
      const rh = Math.abs(b.y - a.y)
      ctx.beginPath()
      if (m.type === 'ellipse') {
        ctx.ellipse(x + rw / 2, y + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2)
      } else {
        ctx.rect(x, y, rw, rh)
      }
      ctx.stroke()
      if (m.value) ctx.fillText(m.value, x + 6 * dpr, y - 6 * dpr)
    }
  }
  ctx.restore()
}

export function formatDicomDate(raw: string) {
  if (!raw || raw.length < 8) return raw || '—'
  return `${raw.slice(6, 8)}/${raw.slice(4, 6)}/${raw.slice(0, 4)}`
}

export function formatDicomTime(raw: string) {
  if (!raw || raw.length < 4) return raw || ''
  const hh = raw.slice(0, 2)
  const mm = raw.slice(2, 4)
  const ss = raw.length >= 6 ? raw.slice(4, 6) : '00'
  return `${hh}:${mm}:${ss}`
}

export function displayName(dicomName: string) {
  const parts = dicomName.split('^').filter(Boolean)
  if (parts.length === 0) return dicomName
  if (parts.length === 1) return parts[0]
  return `${parts.slice(1).join(' ')} ${parts[0]}`.trim()
}
