import type { MprVolume } from '../lib/mpr'
import type { ProjectionMode, VrPreset } from './presets'

export interface ClipState {
  enabled: boolean
  xMax: number
  yMax: number
  zMax: number
  xMin: number
  yMin: number
  zMin: number
}

export interface CameraState {
  rotX: number
  rotY: number
  zoom: number
  panX: number
  panY: number
}

export type RenderQuality = 'low' | 'medium' | 'high'

const DEFAULT_CAMERA: CameraState = { rotX: 0.35, rotY: -0.6, zoom: 1.1, panX: 0, panY: 0 }

const DEFAULT_CLIP: ClipState = {
  enabled: false,
  xMin: 0,
  yMin: 0,
  zMin: 0,
  xMax: 1,
  yMax: 1,
  zMax: 1,
}

const VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FS = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;

uniform sampler3D uVol;
uniform sampler3D uSeg;
uniform vec3 uShape;
uniform vec3 uSpacing;
uniform mat3 uRot;
uniform float uZoom;
uniform vec2 uPan;
uniform float uOpacity;
uniform float uThreshold;
uniform vec3 uColor;
uniform float uProjMode; // 0=VR 1=MIP 2=MinIP 3=AIP
uniform float uSegVisible;
uniform vec3 uClipMin;
uniform vec3 uClipMax;
uniform float uSteps;

vec3 rotateCam(vec3 p) {
  return uRot * p;
}

float sampleVol(vec3 uvw) {
  return texture(uVol, uvw).r;
}

float sampleSeg(vec3 uvw) {
  return texture(uSeg, uvw).r;
}

void main() {
  vec2 uv = (vUv - 0.5) / uZoom - uPan;
  float maxDim = max(uShape.x * uSpacing.x, max(uShape.y * uSpacing.y, uShape.z * uSpacing.z));
  vec3 aspect = vec3(uShape.x * uSpacing.x, uShape.y * uSpacing.y, uShape.z * uSpacing.z) / maxDim;

  vec3 ro = rotateCam(vec3(uv.x * aspect.x, uv.y * aspect.y, 1.6));
  vec3 rd = normalize(rotateCam(vec3(0.0, 0.0, -1.0)));

  vec3 boxMin = -0.5 * aspect;
  vec3 boxMax = 0.5 * aspect;
  vec3 invRd = 1.0 / rd;
  vec3 t0 = (boxMin - ro) * invRd;
  vec3 t1 = (boxMax - ro) * invRd;
  vec3 tmin = min(t0, t1);
  vec3 tmax = max(t0, t1);
  float tNear = max(max(tmin.x, tmin.y), tmin.z);
  float tFar = min(min(tmax.x, tmax.y), tmax.z);
  if (tNear > tFar || tFar < 0.0) {
    outColor = vec4(0.04, 0.07, 0.1, 1.0);
    return;
  }
  tNear = max(tNear, 0.0);

  float steps = max(48.0, uSteps);
  float dt = (tFar - tNear) / steps;
  vec4 acc = vec4(0.0);
  float mip = 0.0;
  float minip = 1.0;
  float aipSum = 0.0;
  float aipN = 0.0;
  bool anySample = false;

  for (float i = 0.0; i < 512.0; i++) {
    if (i >= steps) break;
    float t = tNear + (i + 0.5) * dt;
    vec3 p = ro + rd * t;
    vec3 uvw = (p / aspect) + 0.5;
    if (any(lessThan(uvw, uClipMin)) || any(greaterThan(uvw, uClipMax))) continue;

    float d = sampleVol(uvw);
    anySample = true;

    if (uProjMode > 0.5 && uProjMode < 1.5) {
      mip = max(mip, d);
      continue;
    }
    if (uProjMode > 1.5 && uProjMode < 2.5) {
      minip = min(minip, d);
      continue;
    }
    if (uProjMode > 2.5) {
      aipSum += d;
      aipN += 1.0;
      continue;
    }

    float alpha = smoothstep(uThreshold, uThreshold + 0.25, d) * uOpacity;
    if (alpha < 0.002) continue;
    vec3 rgb = uColor * d;
    if (uSegVisible > 0.5) {
      float s = sampleSeg(uvw);
      if (s > 0.02) {
        float id = floor(s * 7.0 + 0.5);
        vec3 segCol = vec3(
          fract(id * 0.37),
          fract(id * 0.61 + 0.2),
          fract(id * 0.17 + 0.45)
        );
        rgb = mix(rgb, segCol, 0.75);
        alpha = max(alpha, 0.55);
      }
    }
    acc.rgb += (1.0 - acc.a) * alpha * rgb;
    acc.a += (1.0 - acc.a) * alpha;
    if (acc.a > 0.97) break;
  }

  vec3 bg = vec3(0.04, 0.07, 0.1);
  if (uProjMode > 0.5 && uProjMode < 1.5) {
    outColor = vec4(vec3(anySample ? mip : 0.0), 1.0);
  } else if (uProjMode > 1.5 && uProjMode < 2.5) {
    outColor = vec4(vec3(anySample ? minip : 0.0), 1.0);
  } else if (uProjMode > 2.5) {
    float avg = aipN > 0.0 ? aipSum / aipN : 0.0;
    outColor = vec4(vec3(avg), 1.0);
  } else {
    outColor = vec4(mix(bg, acc.rgb, acc.a), 1.0);
  }
}`

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'shader error'
    gl.deleteShader(sh)
    throw new Error(log)
  }
  return sh
}

function mat3Rot(rotX: number, rotY: number): Float32Array {
  const cx = Math.cos(rotX)
  const sx = Math.sin(rotX)
  const cy = Math.cos(rotY)
  const sy = Math.sin(rotY)
  return new Float32Array([cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx])
}

function normalizeToU8(vol: MprVolume, center: number, width: number): Uint8Array {
  const out = new Uint8Array(vol.data.length)
  const lo = center - width / 2
  const hi = center + width / 2
  const span = Math.max(1e-3, hi - lo)
  for (let i = 0; i < vol.data.length; i++) {
    const t = (vol.data[i] - lo) / span
    out[i] = Math.max(0, Math.min(255, Math.round(t * 255)))
  }
  return out
}

function projModeCode(mode: ProjectionMode): number {
  if (mode === 'mip') return 1
  if (mode === 'minip') return 2
  if (mode === 'aip') return 3
  return 0
}

function qualitySteps(q: RenderQuality, vol: MprVolume): number {
  const base = Math.max(vol.cols, vol.rows, vol.depth)
  if (q === 'low') return Math.min(96, Math.max(48, base * 0.6))
  if (q === 'high') return Math.min(320, Math.max(160, base * 2.2))
  return Math.min(220, Math.max(96, base * 1.4))
}

export class VolumeRenderer {
  private canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private vao: WebGLVertexArrayObject | null = null
  private volTex: WebGLTexture | null = null
  private segTex: WebGLTexture | null = null
  private vol: MprVolume | null = null
  private destroyed = false
  private raf = 0
  private cpuFallback = false
  private quality: RenderQuality = 'medium'
  private projection: ProjectionMode = 'vr'
  private interactMode: 'rotate' | 'pan' | 'zoom' = 'rotate'
  /** True while pointer is dragging — forces low-cost preview paint. */
  private interacting = false
  private paintQueued = false
  private lastWlKey = ''
  private cachedU8: Uint8Array | null = null

  camera: CameraState = { ...DEFAULT_CAMERA }
  clip: ClipState = { ...DEFAULT_CLIP }
  preset: VrPreset | null = null
  segVisible = true
  private drag: null | { x: number; y: number; button: number } = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      desynchronized: true,
    })
    if (!gl) {
      this.cpuFallback = true
      this.quality = 'low'
      this.bindInput()
      return
    }
    this.gl = gl
    this.initPipeline()
    this.bindInput()
  }

  private initPipeline() {
    const gl = this.gl!
    const vs = compile(gl, gl.VERTEX_SHADER, VS)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FS)
    const prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'link error')
    }
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    this.program = prog

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
    this.vao = gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  }

  /** Coalesce paints to one per animation frame — prevents main-thread freezes. */
  private schedulePaint(full = false) {
    if (full) this.interacting = false
    if (this.paintQueued) return
    this.paintQueued = true
    this.raf = requestAnimationFrame(() => {
      this.paintQueued = false
      this.paint()
    })
  }

  private bindInput() {
    const el = this.canvas
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, button: e.button }
      this.interacting = true
    })
    const endDrag = () => {
      if (!this.drag && !this.interacting) return
      this.drag = null
      this.interacting = false
      this.schedulePaint(true)
    }
    el.addEventListener('pointerup', endDrag)
    el.addEventListener('pointercancel', endDrag)
    el.addEventListener('pointermove', (e) => {
      if (!this.drag) return
      const dx = e.clientX - this.drag.x
      const dy = e.clientY - this.drag.y
      this.drag.x = e.clientX
      this.drag.y = e.clientY
      const mode =
        this.drag.button === 2 || e.shiftKey
          ? 'pan'
          : this.drag.button === 1 || e.altKey
            ? 'zoom'
            : this.interactMode
      if (mode === 'pan') {
        this.camera.panX += (dx * 0.002) / this.camera.zoom
        this.camera.panY -= (dy * 0.002) / this.camera.zoom
      } else if (mode === 'zoom') {
        this.camera.zoom = Math.max(0.35, Math.min(4, this.camera.zoom * (1 - dy * 0.01)))
      } else {
        this.camera.rotY += dx * 0.01
        this.camera.rotX += dy * 0.01
        this.camera.rotX = Math.max(-1.4, Math.min(1.4, this.camera.rotX))
      }
      this.schedulePaint()
    })
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.camera.zoom = Math.max(
          0.35,
          Math.min(4, this.camera.zoom * (e.deltaY > 0 ? 0.92 : 1.08)),
        )
        this.interacting = true
        this.schedulePaint()
        // settle to full quality shortly after scroll stops
        window.setTimeout(() => {
          if (!this.drag) {
            this.interacting = false
            this.schedulePaint(true)
          }
        }, 140)
      },
      { passive: false },
    )
    el.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  setInteractMode(mode: 'rotate' | 'pan' | 'zoom') {
    this.interactMode = mode
  }

  setQuality(q: RenderQuality) {
    this.quality = q
    this.schedulePaint(true)
  }

  setProjection(mode: ProjectionMode) {
    this.projection = mode
    this.schedulePaint(true)
  }

  resetCamera() {
    this.camera = { ...DEFAULT_CAMERA }
    this.schedulePaint(true)
  }

  resetClip() {
    this.clip = { ...DEFAULT_CLIP }
    this.schedulePaint(true)
  }

  setVolume(vol: MprVolume, preset: VrPreset) {
    this.vol = vol
    this.preset = preset
    this.projection = preset.mode
    this.lastWlKey = ''
    this.cachedU8 = null
    if (!this.cpuFallback) {
      this.uploadVolume(true)
      this.uploadSeg(new Uint8Array(vol.data.length))
    }
    this.schedulePaint(true)
  }

  setPreset(preset: VrPreset) {
    const prev = this.preset
    this.preset = preset
    this.projection = preset.mode
    const wlChanged =
      !prev ||
      prev.windowCenter !== preset.windowCenter ||
      prev.windowWidth !== preset.windowWidth
    if (this.vol && !this.cpuFallback && wlChanged) this.uploadVolume(true)
    this.schedulePaint(true)
  }

  /** Live W/L without changing named preset identity. */
  setWindowLevel(center: number, width: number) {
    if (!this.preset) return
    this.preset = { ...this.preset, windowCenter: center, windowWidth: width }
    if (this.vol && !this.cpuFallback) this.uploadVolume(true)
    this.schedulePaint(true)
  }

  setOpacity(opacity: number) {
    if (!this.preset) return
    this.preset = { ...this.preset, opacity }
    // Opacity is a shader uniform — no volume re-upload.
    this.schedulePaint(true)
  }

  setSegmentation(labels: Uint8Array) {
    if (!this.vol) return
    if (!this.cpuFallback) this.uploadSeg(labels)
    this.schedulePaint(true)
  }

  setClip(clip: ClipState) {
    this.clip = clip
    this.schedulePaint(true)
  }

  get usingCpuFallback() {
    return this.cpuFallback
  }

  get qualityLevel() {
    return this.quality
  }

  get projectionMode() {
    return this.projection
  }

  private uploadVolume(force = false) {
    const gl = this.gl
    if (!gl || !this.vol || !this.preset) return
    const vol = this.vol
    const preset = this.preset
    const wlKey = `${preset.windowCenter}|${preset.windowWidth}|${vol.cols}x${vol.rows}x${vol.depth}`
    if (!force && wlKey === this.lastWlKey && this.cachedU8) return
    const u8 = normalizeToU8(vol, preset.windowCenter, preset.windowWidth)
    this.cachedU8 = u8
    this.lastWlKey = wlKey
    if (!this.volTex) this.volTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_3D, this.volTex)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.R8,
      vol.cols,
      vol.rows,
      vol.depth,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      u8,
    )
  }

  private uploadSeg(labels: Uint8Array) {
    const gl = this.gl
    if (!gl || !this.vol) return
    const vol = this.vol
    if (!this.segTex) this.segTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_3D, this.segTex)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const data =
      labels.length === vol.data.length ? labels : new Uint8Array(vol.data.length)
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      gl.R8,
      vol.cols,
      vol.rows,
      vol.depth,
      0,
      gl.RED,
      gl.UNSIGNED_BYTE,
      data,
    )
  }

  resize() {
    const canvas = this.canvas
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr))
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    this.gl?.viewport(0, 0, w, h)
  }

  private paintCpuMip() {
    if (!this.vol || !this.preset) return
    // Cap backing store during interaction to avoid freezing the UI thread.
    const canvas = this.canvas
    const dprCap = this.interacting ? 1 : Math.min(1.5, window.devicePixelRatio || 1)
    const cssW = Math.max(1, canvas.clientWidth)
    const cssH = Math.max(1, canvas.clientHeight)
    const bw = Math.max(1, Math.floor(cssW * dprCap))
    const bh = Math.max(1, Math.floor(cssH * dprCap))
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw
      canvas.height = bh
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const vol = this.vol
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#0a121a'
    ctx.fillRect(0, 0, w, h)
    // Preview resolution: keep interaction under ~120² samples.
    const maxSide = this.interacting
      ? 120
      : this.quality === 'low'
        ? 160
        : this.quality === 'high'
          ? 280
          : 220
    const target = Math.min(maxSide, Math.floor(Math.min(w, h) * 0.85 * Math.min(1.4, this.camera.zoom)))
    const iw = Math.max(32, target)
    const ih = Math.max(32, target)
    const img = ctx.createImageData(iw, ih)
    const cy = Math.cos(this.camera.rotY)
    const sy = Math.sin(this.camera.rotY)
    const cx = Math.cos(this.camera.rotX)
    const sx = Math.sin(this.camera.rotX)
    const lo = this.preset.windowCenter - this.preset.windowWidth / 2
    const hi = this.preset.windowCenter + this.preset.windowWidth / 2
    const span = Math.max(1e-3, hi - lo)
    const mode = this.projection
    const steps = this.interacting
      ? 12
      : this.quality === 'low'
        ? 18
        : this.quality === 'high'
          ? 36
          : 24
    const cols = vol.cols
    const rows = vol.rows
    const depth = vol.depth
    const data = vol.data
    const clipOn = this.clip.enabled
    for (let py = 0; py < ih; py++) {
      for (let px = 0; px < iw; px++) {
        const u = (px / iw - 0.5) * 2
        const v = (py / ih - 0.5) * 2
        let mip = -Infinity
        let minip = Infinity
        let sum = 0
        let n = 0
        for (let t = 0; t < steps; t++) {
          const z = 1.2 - (t / Math.max(1, steps - 1)) * 2.4
          const y1 = v * cx - z * sx
          const z1 = v * sx + z * cx
          const x2 = u * cy + z1 * sy
          const z2 = -u * sy + z1 * cy
          const vx = (x2 * 0.5 + 0.5) * (cols - 1)
          const vy = (y1 * 0.5 + 0.5) * (rows - 1)
          const vz = (z2 * 0.5 + 0.5) * (depth - 1)
          if (vx < 0 || vy < 0 || vz < 0 || vx >= cols || vy >= rows || vz >= depth) continue
          if (clipOn) {
            const nx = vx / Math.max(1, cols - 1)
            const ny = vy / Math.max(1, rows - 1)
            const nz = vz / Math.max(1, depth - 1)
            if (
              nx < this.clip.xMin ||
              nx > this.clip.xMax ||
              ny < this.clip.yMin ||
              ny > this.clip.yMax ||
              nz < this.clip.zMin ||
              nz > this.clip.zMax
            ) {
              continue
            }
          }
          const xi = (vx + 0.5) | 0
          const yi = (vy + 0.5) | 0
          const zi = (vz + 0.5) | 0
          const val = data[zi * rows * cols + yi * cols + xi]
          if (val > mip) mip = val
          if (val < minip) minip = val
          sum += val
          n++
        }
        let raw = 0
        if (mode === 'minip') raw = minip === Infinity ? lo : minip
        else if (mode === 'aip') raw = n ? sum / n : lo
        else raw = mip === -Infinity ? lo : mip
        const g = (((raw - lo) / span) * 255) | 0
        const gg = g < 0 ? 0 : g > 255 ? 255 : g
        const o = (py * iw + px) * 4
        img.data[o] = gg
        img.data[o + 1] = gg
        img.data[o + 2] = gg
        img.data[o + 3] = 255
      }
    }
    // Upscale preview into canvas (fast) — avoids painting millions of CPU rays.
    const dw = Math.min(w, h) * 0.85 * Math.min(1.6, this.camera.zoom)
    const ox = (w - dw) / 2 + this.camera.panX * w
    const oy = (h - dw) / 2 - this.camera.panY * h
    const tmp = document.createElement('canvas')
    tmp.width = iw
    tmp.height = ih
    tmp.getContext('2d')!.putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(tmp, ox, oy, dw, dw)
    ctx.fillStyle = 'rgba(159,247,239,0.85)'
    ctx.font = `${Math.max(10, Math.floor(12 * dprCap))}px sans-serif`
    ctx.fillText(
      `CPU ${mode.toUpperCase()} · ${this.interacting ? 'preview' : 'settle'} (WebGL2 off)`,
      8,
      18,
    )
  }

  paint() {
    if (this.destroyed || !this.vol || !this.preset) return
    if (this.cpuFallback || !this.gl || !this.program) {
      this.paintCpuMip()
      return
    }
    this.resize()
    const gl = this.gl
    const vol = this.vol
    const preset = this.preset
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vao)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_3D, this.volTex)
    gl.uniform1i(gl.getUniformLocation(this.program, 'uVol'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_3D, this.segTex)
    gl.uniform1i(gl.getUniformLocation(this.program, 'uSeg'), 1)
    gl.uniform3f(gl.getUniformLocation(this.program, 'uShape'), vol.cols, vol.rows, vol.depth)
    gl.uniform3f(
      gl.getUniformLocation(this.program, 'uSpacing'),
      vol.spacing[1],
      vol.spacing[0],
      vol.spacing[2],
    )
    gl.uniformMatrix3fv(
      gl.getUniformLocation(this.program, 'uRot'),
      false,
      mat3Rot(this.camera.rotX, this.camera.rotY),
    )
    gl.uniform1f(gl.getUniformLocation(this.program, 'uZoom'), this.camera.zoom)
    gl.uniform2f(
      gl.getUniformLocation(this.program, 'uPan'),
      this.camera.panX,
      this.camera.panY,
    )
    gl.uniform1f(gl.getUniformLocation(this.program, 'uOpacity'), preset.opacity)
    gl.uniform1f(gl.getUniformLocation(this.program, 'uThreshold'), preset.threshold)
    gl.uniform3f(
      gl.getUniformLocation(this.program, 'uColor'),
      preset.color[0],
      preset.color[1],
      preset.color[2],
    )
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'uProjMode'),
      projModeCode(this.projection),
    )
    gl.uniform1f(
      gl.getUniformLocation(this.program, 'uSegVisible'),
      this.segVisible ? 1 : 0,
    )
    const c = this.clip.enabled
      ? this.clip
      : { xMin: 0, yMin: 0, zMin: 0, xMax: 1, yMax: 1, zMax: 1 }
    gl.uniform3f(gl.getUniformLocation(this.program, 'uClipMin'), c.xMin, c.yMin, c.zMin)
    gl.uniform3f(gl.getUniformLocation(this.program, 'uClipMax'), c.xMax, c.yMax, c.zMax)
    const steps = this.interacting
      ? Math.min(96, qualitySteps('low', vol))
      : qualitySteps(this.quality, vol)
    gl.uniform1f(gl.getUniformLocation(this.program, 'uSteps'), steps)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  capturePng(): string {
    this.interacting = false
    this.paint()
    return this.canvas.toDataURL('image/png')
  }

  destroy() {
    this.destroyed = true
    this.paintQueued = false
    cancelAnimationFrame(this.raf)
    this.cachedU8 = null
    const gl = this.gl
    if (gl) {
      if (this.volTex) gl.deleteTexture(this.volTex)
      if (this.segTex) gl.deleteTexture(this.segTex)
      if (this.program) gl.deleteProgram(this.program)
      if (this.vao) gl.deleteVertexArray(this.vao)
      const ext = gl.getExtension('WEBGL_lose_context')
      ext?.loseContext()
    }
    this.gl = null
    this.vol = null
  }
}
