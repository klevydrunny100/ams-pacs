export interface SharePayload {
  title: string
  text: string
  fileName: string
  canvas: HTMLCanvasElement
}

export type ShareChannel = 'whatsapp' | 'gmail' | 'native'

function downloadDataUrl(dataUrl: string, fileName: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function dataUrlToFile(dataUrl: string, fileName: string): File | null {
  try {
    const [header, body] = dataUrl.split(',')
    if (!header || body == null) return null
    const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/png'
    const bin = atob(body)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new File([bytes], fileName, { type: mime })
  } catch {
    return null
  }
}

/** Draw patient/study caption onto a copy of the viewport for sharing. */
export function composeShareCanvas(
  source: HTMLCanvasElement,
  lines: string[],
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  const pad = 16
  const lineH = 18
  const footerH = pad * 2 + lines.length * lineH
  out.width = source.width
  out.height = source.height + footerH
  const ctx = out.getContext('2d')
  if (!ctx) return source
  ctx.fillStyle = '#05080f'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(source, 0, 0)
  ctx.fillStyle = 'rgba(8, 18, 28, 0.96)'
  ctx.fillRect(0, source.height, out.width, footerH)
  ctx.fillStyle = '#e8eef4'
  ctx.font = '14px "Outfit", "Segoe UI", sans-serif'
  lines.forEach((line, i) => {
    ctx.fillText(line, pad, source.height + pad + (i + 0.75) * lineH)
  })
  return out
}

function openExternal(url: string) {
  // Do NOT pass "noopener" in the features string — many browsers then return
  // null from window.open even when the tab opened, which falsely triggered
  // same-tab navigation and left the PACS page stuck on WhatsApp/Gmail.
  const win = window.open(url, '_blank')
  if (win) {
    try {
      win.opener = null
    } catch {
      /* ignore */
    }
    return true
  }
  return false
}

export function openWhatsApp(text: string) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`
  if (!openExternal(url)) {
    // Popup blocked only — last resort
    window.location.assign(url)
  }
}

export function openGmail(subject: string, body: string) {
  const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  if (!openExternal(url)) {
    window.location.assign(
      `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    )
  }
}

/**
 * Channel-aware share. Opens WhatsApp/Gmail in the same user-gesture tick
 * (avoids popup blockers after await), downloads the PNG, and on mobile
 * prefers the native share sheet with the image attached.
 */
export async function shareViaChannel(
  channel: ShareChannel,
  payload: SharePayload,
): Promise<'shared' | 'opened' | 'downloaded' | 'cancelled'> {
  // toDataURL is synchronous — keep user gesture for window.open
  const dataUrl = payload.canvas.toDataURL('image/png')
  const file = dataUrlToFile(dataUrl, payload.fileName)

  // Mobile: native share with image (user can pick WhatsApp / Gmail / Files)
  const canNativeFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    !!file &&
    (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }))

  if ((channel === 'native' || channel === 'whatsapp' || channel === 'gmail') && canNativeFileShare) {
    if (typeof navigator.share === 'function' && file) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          files: [file],
        })
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
        // fall through to channel-specific open
      }
    }
  }

  // Always download PNG so the user can attach it
  downloadDataUrl(dataUrl, payload.fileName)

  if (channel === 'whatsapp') {
    const tip =
      payload.text +
      '\n\n(Anexe a imagem PNG que acabou de ser guardada: ' +
      payload.fileName +
      ')'
    openWhatsApp(tip)
    return 'opened'
  }

  if (channel === 'gmail') {
    const tip =
      payload.text +
      '\n\nAnexe a imagem PNG descarregada: ' +
      payload.fileName
    openGmail(payload.title, tip)
    return 'opened'
  }

  // native without Web Share support
  return 'downloaded'
}

/** @deprecated use shareViaChannel */
export async function shareWithApps(
  payload: SharePayload,
): Promise<'shared' | 'downloaded' | 'copied' | 'cancelled'> {
  const result = await shareViaChannel('native', payload)
  if (result === 'opened') return 'downloaded'
  return result
}

export function buildShareText(opts: {
  lang: 'pt' | 'en' | 'fr'
  modality: string
  studyDesc: string
  seriesDesc: string
  institution: string
  anonymize: boolean
  patientLabel?: string
  patientId?: string
  studyDate?: string
}) {
  const patient = opts.anonymize
    ? opts.lang === 'fr'
      ? 'Patient : [anonymisé]'
      : opts.lang === 'en'
        ? 'Patient: [anonymized]'
        : 'Paciente: [anonimizado]'
    : opts.lang === 'fr'
      ? `Patient : ${opts.patientLabel || '—'}${opts.patientId ? ` (${opts.patientId})` : ''}`
      : opts.lang === 'en'
        ? `Patient: ${opts.patientLabel || '—'}${opts.patientId ? ` (${opts.patientId})` : ''}`
        : `Paciente: ${opts.patientLabel || '—'}${opts.patientId ? ` (${opts.patientId})` : ''}`

  const institution = opts.anonymize
    ? opts.lang === 'fr'
      ? 'Institution : [masquée]'
      : opts.lang === 'en'
        ? 'Institution: [hidden]'
        : 'Instituição: [oculto]'
    : opts.lang === 'fr'
      ? `Institution : ${opts.institution || '—'}`
      : opts.lang === 'en'
        ? `Institution: ${opts.institution || '—'}`
        : `Instituição: ${opts.institution || '—'}`

  const dateLine = opts.studyDate
    ? opts.lang === 'fr'
      ? `Date : ${opts.studyDate}`
      : opts.lang === 'en'
        ? `Date: ${opts.studyDate}`
        : `Data: ${opts.studyDate}`
    : null

  const lines =
    opts.lang === 'pt'
      ? [
          'AMS PACS — partilha de vista',
          patient,
          `Estudo: ${opts.studyDesc || '—'}`,
          `Série: ${opts.modality} · ${opts.seriesDesc || '—'}`,
          ...(dateLine ? [dateLine] : []),
          institution,
          'Nota: imagem de visualização — não substitui o exame original nem validação clínica.',
        ]
      : opts.lang === 'fr'
        ? [
            'AMS PACS — partage de vue',
            patient,
            `Étude : ${opts.studyDesc || '—'}`,
            `Série : ${opts.modality} · ${opts.seriesDesc || '—'}`,
            ...(dateLine ? [dateLine] : []),
            institution,
            'Note : image de visualisation — ne remplace pas l’examen ni la validation clinique.',
          ]
        : [
            'AMS PACS — shared view',
            patient,
            `Study: ${opts.studyDesc || '—'}`,
            `Series: ${opts.modality} · ${opts.seriesDesc || '—'}`,
            ...(dateLine ? [dateLine] : []),
            institution,
            'Note: visualization image — not a substitute for the original exam or clinical validation.',
          ]

  return lines.join('\n')
}

export function shareCaptionLines(opts: {
  anonymize: boolean
  patientLabel?: string
  studyDesc: string
  modality: string
  seriesDesc: string
}): string[] {
  if (opts.anonymize) {
    return [
      'AMS PACS',
      `Estudo: ${opts.studyDesc || '—'}`,
      `${opts.modality} · ${opts.seriesDesc || '—'}`,
      'Paciente anonimizado',
    ]
  }
  return [
    'AMS PACS',
    opts.patientLabel || '—',
    `Estudo: ${opts.studyDesc || '—'}`,
    `${opts.modality} · ${opts.seriesDesc || '—'}`,
  ]
}
