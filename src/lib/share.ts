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

export async function shareWithApps(payload: SharePayload): Promise<'shared' | 'downloaded' | 'copied' | 'cancelled'> {
  const blob = await canvasToBlob(payload.canvas)
  if (!blob) throw new Error('export failed')

  const file = new File([blob], payload.fileName, { type: 'image/png' })

  // Native share sheet (WhatsApp, Messages, Mail, Drive, etc.)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const data: ShareData = {
      title: payload.title,
      text: payload.text,
    }
    const canFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true
    if (canFiles) {
      try {
        await navigator.share({ ...data, files: [file] })
        return 'shared'
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
        // fall through to text-only / download
      }
    }
    try {
      await navigator.share(data)
      // still offer the image as download after text share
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

export function openTelegram(text: string) {
  const url = `https://t.me/share/url?url=${encodeURIComponent('')}&text=${encodeURIComponent(text)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function openGmail(subject: string, body: string) {
  const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function openEmail(subject: string, body: string) {
  const url = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.location.href = url
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text)
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function buildShareText(opts: {
  lang: 'pt' | 'en' | 'fr'
  modality: string
  studyDesc: string
  seriesDesc: string
  institution: string
  anonymize: boolean
  patientLabel?: string
}) {
  const lines =
    opts.lang === 'pt'
      ? [
          'AMS PACS — partilha de vista',
          opts.anonymize ? 'Paciente: [anonimizado]' : `Paciente: ${opts.patientLabel || '—'}`,
          `Estudo: ${opts.studyDesc}`,
          `Série: ${opts.modality} · ${opts.seriesDesc}`,
          `Instituição: ${opts.anonymize ? '[oculto]' : opts.institution}`,
          'Nota: imagem de visualização — não substitui o exame original nem validação clínica.',
        ]
      : opts.lang === 'fr'
        ? [
            'AMS PACS — partage de vue',
            opts.anonymize ? 'Patient : [anonymisé]' : `Patient : ${opts.patientLabel || '—'}`,
            `Étude : ${opts.studyDesc}`,
            `Série : ${opts.modality} · ${opts.seriesDesc}`,
            `Institution : ${opts.anonymize ? '[masquée]' : opts.institution}`,
            'Note : image de visualisation — ne remplace pas l’examen ni la validation clinique.',
          ]
        : [
            'AMS PACS — shared view',
            opts.anonymize ? 'Patient: [anonymized]' : `Patient: ${opts.patientLabel || '—'}`,
            `Study: ${opts.studyDesc}`,
            `Series: ${opts.modality} · ${opts.seriesDesc}`,
            `Institution: ${opts.anonymize ? '[hidden]' : opts.institution}`,
            'Note: visualization image — not a substitute for the original exam or clinical validation.',
          ]
  return lines.join('\n')
}
