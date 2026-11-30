export interface SharePayload {
  title: string
  text: string
  fileName: string
  canvas: HTMLCanvasElement
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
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

export async function shareWithApps(
  payload: SharePayload,
): Promise<'shared' | 'downloaded' | 'copied' | 'cancelled'> {
  const blob = await canvasToBlob(payload.canvas)
  if (!blob) throw new Error('export failed')

  const file = new File([blob], payload.fileName, { type: 'image/png' })

  // Native share sheet with image file (mobile WhatsApp / iOS share)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const withFiles = { title: payload.title, text: payload.text, files: [file] }
    const textOnly = { title: payload.title, text: payload.text }

    if (typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share(withFiles)
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      }
    }

    try {
      await navigator.share(textOnly)
      downloadBlob(blob, payload.fileName)
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
    }
  }

  downloadBlob(blob, payload.fileName)
  return 'downloaded'
}

export function openWhatsApp(text: string) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function openGmail(subject: string, body: string) {
  const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.open(url, '_blank', 'noopener,noreferrer')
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
