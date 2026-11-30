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
  a.rel = 'noopener'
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

/**
 * Open an external URL without navigating away from AMS PACS.
 * Prefer a synthetic <a target=_blank> click (more reliable on mobile than
 * window.open after menu close). Never use location.assign.
 */
function openExternal(url: string): boolean {
  try {
    const a = document.createElement('a')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  } catch {
    /* fall through */
  }
  try {
    const win = window.open(url, '_blank')
    if (win) {
      try {
        win.opener = null
      } catch {
        /* ignore */
      }
      return true
    }
  } catch {
    /* ignore */
  }
  return false
}

export function whatsAppShareUrl(text: string) {
  // api.whatsapp.com is more reliable across desktop + mobile than wa.me alone
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
}

export function gmailShareUrl(subject: string, body: string) {
  return `https://mail.google.com/mail/?view=cm&fs=1&tf=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function openWhatsApp(text: string) {
  return openExternal(whatsAppShareUrl(text))
}

export function openGmail(subject: string, body: string) {
  return openExternal(gmailShareUrl(subject, body))
}

function canShareFiles(file: File) {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] }))
  )
}

/**
 * Channel-aware share.
 *
 * Critical: open WhatsApp/Gmail in the same user-gesture turn (no await before
 * openExternal). Never navigate the AMS tab away. PNG is downloaded so the
 * user can attach it. On mobile, native Web Share with the image is used only
 * for the generic "native" channel — dedicated WhatsApp/Gmail buttons open
 * those apps directly with the text.
 */
export async function shareViaChannel(
  channel: ShareChannel,
  payload: SharePayload,
): Promise<'shared' | 'opened' | 'downloaded' | 'cancelled'> {
  // Synchronous — keep user gesture for opening tabs
  const dataUrl = payload.canvas.toDataURL('image/png')
  const file = dataUrlToFile(dataUrl, payload.fileName)

  const tipWhatsApp =
    payload.text +
    '\n\n(Anexe a imagem PNG guardada no telemóvel/PC: ' +
    payload.fileName +
    ')'
  const tipGmail =
    payload.text + '\n\nAnexe a imagem PNG descarregada: ' + payload.fileName

  // Generic native share sheet (image + text) — only when explicitly requested
  if (channel === 'native' && file && canShareFiles(file)) {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        files: [file],
      })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      // fall through to download
    }
    downloadDataUrl(dataUrl, payload.fileName)
    return 'downloaded'
  }

  if (channel === 'whatsapp') {
    // Open WhatsApp FIRST (same gesture), then download PNG for attachment
    const opened = openWhatsApp(tipWhatsApp)
    downloadDataUrl(dataUrl, payload.fileName)

    // On phones: also offer the system share sheet with the image so the user
    // can send the PNG into WhatsApp in one step (extra sheet — only if the
    // direct open failed or as a follow-up when share is available).
    if (!opened && file && canShareFiles(file)) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          files: [file],
        })
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      }
    }
    return opened ? 'opened' : 'downloaded'
  }

  if (channel === 'gmail') {
    const opened = openGmail(payload.title, tipGmail)
    downloadDataUrl(dataUrl, payload.fileName)
    if (!opened && file && canShareFiles(file)) {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
          files: [file],
        })
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      }
    }
    return opened ? 'opened' : 'downloaded'
  }

  downloadDataUrl(dataUrl, payload.fileName)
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
