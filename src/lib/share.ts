/** Draw patient/study caption onto a copy of the viewport for export. */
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

export function buildShareText(opts: {
  lang: 'pt' | 'en' | 'fr' | 'es' | 'de' | 'zh'
  modality: string
  studyDesc: string
  seriesDesc: string
  institution: string
  anonymize: boolean
  patientLabel?: string
  patientId?: string
  studyDate?: string
}) {
  const L: Record<
    typeof opts.lang,
    {
      title: string
      patient: string
      patientAnon: string
      study: string
      series: string
      date: string
      institution: string
      institutionAnon: string
      note: string
    }
  > = {
    pt: {
      title: 'AMS PACS — extrair vista',
      patient: 'Paciente',
      patientAnon: 'Paciente: [anonimizado]',
      study: 'Estudo',
      series: 'Série',
      date: 'Data',
      institution: 'Instituição',
      institutionAnon: 'Instituição: [oculto]',
      note: 'Nota: imagem de visualização — não substitui o exame original nem validação clínica.',
    },
    en: {
      title: 'AMS PACS — exported view',
      patient: 'Patient',
      patientAnon: 'Patient: [anonymized]',
      study: 'Study',
      series: 'Series',
      date: 'Date',
      institution: 'Institution',
      institutionAnon: 'Institution: [hidden]',
      note: 'Note: visualization image — not a substitute for the original exam or clinical validation.',
    },
    fr: {
      title: 'AMS PACS — vue exportée',
      patient: 'Patient',
      patientAnon: 'Patient : [anonymisé]',
      study: 'Étude',
      series: 'Série',
      date: 'Date',
      institution: 'Institution',
      institutionAnon: 'Institution : [masquée]',
      note: 'Note : image de visualisation — ne remplace pas l’examen ni la validation clinique.',
    },
    es: {
      title: 'AMS PACS — vista exportada',
      patient: 'Paciente',
      patientAnon: 'Paciente: [anonimizado]',
      study: 'Estudio',
      series: 'Serie',
      date: 'Fecha',
      institution: 'Institución',
      institutionAnon: 'Institución: [oculto]',
      note: 'Nota: imagen de visualización — no sustituye el examen original ni la validación clínica.',
    },
    de: {
      title: 'AMS PACS — exportierte Ansicht',
      patient: 'Patient',
      patientAnon: 'Patient: [anonymisiert]',
      study: 'Studie',
      series: 'Serie',
      date: 'Datum',
      institution: 'Institution',
      institutionAnon: 'Institution: [ausgeblendet]',
      note: 'Hinweis: Visualisierungsbild — ersetzt weder die Originaluntersuchung noch die klinische Validierung.',
    },
    zh: {
      title: 'AMS PACS — 导出视图',
      patient: '患者',
      patientAnon: '患者：[已匿名]',
      study: '检查',
      series: '序列',
      date: '日期',
      institution: '机构',
      institutionAnon: '机构：[已隐藏]',
      note: '说明：可视化图像 — 不能替代原始检查或临床验证。',
    },
  }
  const t = L[opts.lang] || L.en
  const patient = opts.anonymize
    ? t.patientAnon
    : `${t.patient}: ${opts.patientLabel || '—'}${opts.patientId ? ` (${opts.patientId})` : ''}`
  const institution = opts.anonymize
    ? t.institutionAnon
    : `${t.institution}: ${opts.institution || '—'}`
  const dateLine = opts.studyDate ? `${t.date}: ${opts.studyDate}` : null

  return [
    t.title,
    patient,
    `${t.study}: ${opts.studyDesc || '—'}`,
    `${t.series}: ${opts.modality} · ${opts.seriesDesc || '—'}`,
    ...(dateLine ? [dateLine] : []),
    institution,
    t.note,
  ].join('\n')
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
