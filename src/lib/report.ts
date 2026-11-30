export interface ReportData {
  lang: 'pt' | 'en' | 'fr' | 'es' | 'de' | 'zh'
  patientName: string
  patientId: string
  sex: string
  age: string
  studyDesc: string
  seriesDesc: string
  modality: string
  studyDate: string
  institution: string
  findings: string
  impression: string
  physician: string
  imageDataUrl: string
  anonymize: boolean
}

const labels = {
  pt: {
    title: 'Relatório de imagem — AMS PACS',
    patient: 'Paciente',
    id: 'ID',
    sexAge: 'Sexo / Idade',
    study: 'Estudo',
    series: 'Série',
    date: 'Data',
    institution: 'Instituição',
    findings: 'Achados',
    impression: 'Impressão / Conclusão',
    physician: 'Médico',
    image: 'Imagem de referência',
    disclaimer:
      'Documento de demonstração gerado no AMS PACS. Não substitui o relatório oficial nem validação clínica.',
    anon: '[anonimizado]',
  },
  en: {
    title: 'Imaging report — AMS PACS',
    patient: 'Patient',
    id: 'ID',
    sexAge: 'Sex / Age',
    study: 'Study',
    series: 'Series',
    date: 'Date',
    institution: 'Institution',
    findings: 'Findings',
    impression: 'Impression',
    physician: 'Physician',
    image: 'Reference image',
    disclaimer:
      'Demo document generated in AMS PACS. Not a substitute for an official report or clinical validation.',
    anon: '[anonymized]',
  },
  fr: {
    title: 'Compte rendu d’imagerie — AMS PACS',
    patient: 'Patient',
    id: 'ID',
    sexAge: 'Sexe / Âge',
    study: 'Étude',
    series: 'Série',
    date: 'Date',
    institution: 'Institution',
    findings: 'Constatations',
    impression: 'Impression',
    physician: 'Médecin',
    image: 'Image de référence',
    disclaimer:
      'Document de démonstration généré dans AMS PACS. Ne remplace pas un compte rendu officiel.',
    anon: '[anonymisé]',
  },
  es: {
    title: 'Informe de imagen — AMS PACS',
    patient: 'Paciente',
    id: 'ID',
    sexAge: 'Sexo / Edad',
    study: 'Estudio',
    series: 'Serie',
    date: 'Fecha',
    institution: 'Institución',
    findings: 'Hallazgos',
    impression: 'Impresión',
    physician: 'Médico',
    image: 'Imagen de referencia',
    disclaimer:
      'Documento de demostración generado en AMS PACS. No sustituye el informe oficial ni la validación clínica.',
    anon: '[anonimizado]',
  },
  de: {
    title: 'Bildgebungsbericht — AMS PACS',
    patient: 'Patient',
    id: 'ID',
    sexAge: 'Geschlecht / Alter',
    study: 'Studie',
    series: 'Serie',
    date: 'Datum',
    institution: 'Institution',
    findings: 'Befunde',
    impression: 'Beurteilung',
    physician: 'Arzt',
    image: 'Referenzbild',
    disclaimer:
      'Demonstrationsdokument aus AMS PACS. Ersetzt keinen offiziellen Bericht und keine klinische Validierung.',
    anon: '[anonymisiert]',
  },
  zh: {
    title: '影像报告 — AMS PACS',
    patient: '患者',
    id: 'ID',
    sexAge: '性别 / 年龄',
    study: '检查',
    series: '序列',
    date: '日期',
    institution: '机构',
    findings: '所见',
    impression: '印象',
    physician: '医师',
    image: '参考图像',
    disclaimer: 'AMS PACS 生成的演示文档。不能替代正式报告或临床验证。',
    anon: '[已匿名]',
  },
} as const

export function buildReportHtml(data: ReportData): string {
  const L = labels[data.lang] || labels.en || labels.pt
  const patient = data.anonymize ? L.anon : data.patientName || '—'
  const patientId = data.anonymize ? L.anon : data.patientId || '—'
  const institution = data.anonymize ? L.anon : data.institution || '—'
  const physician = data.anonymize ? L.anon : data.physician || '—'

  return `<!DOCTYPE html>
<html lang="${data.lang}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${L.title}</title>
<style>
  :root { color-scheme: light; }
  body { font-family: "Segoe UI", system-ui, sans-serif; margin: 0; color: #102033; background: #f4f7fb; }
  .sheet { max-width: 820px; margin: 0 auto; background: #fff; padding: 28px 32px 40px; box-shadow: 0 8px 30px rgba(16,32,51,.08); }
  header { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #0b3a67; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 22px; font-weight: 800; color: #0b3a67; letter-spacing: .02em; }
  .brand span { color: #00a59e; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .meta { color: #5b6b7c; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 18px; font-size: 14px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e6edf5; vertical-align: top; }
  th { width: 28%; color: #5b6b7c; font-weight: 600; }
  h2 { font-size: 15px; margin: 18px 0 8px; color: #0b3a67; }
  .box { border: 1px solid #d7e2ee; border-radius: 8px; padding: 12px 14px; min-height: 64px; white-space: pre-wrap; background: #fbfcfe; }
  .img-wrap { margin-top: 10px; text-align: center; background: #05080f; border-radius: 8px; padding: 10px; }
  .img-wrap img { max-width: 100%; height: auto; }
  footer { margin-top: 22px; font-size: 11px; color: #7a8a9a; border-top: 1px solid #e6edf5; padding-top: 10px; }
  @media print {
    body { background: #fff; }
    .sheet { box-shadow: none; max-width: none; padding: 0; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <header>
      <div>
        <div class="brand">AMS <span>PACS</span></div>
        <div class="meta">Anytech Medical Service</div>
      </div>
      <div style="text-align:right">
        <h1>${L.title}</h1>
        <div class="meta">${new Date().toLocaleString()}</div>
      </div>
    </header>

    <table>
      <tr><th>${L.patient}</th><td>${escapeHtml(patient)}</td></tr>
      <tr><th>${L.id}</th><td>${escapeHtml(patientId)}</td></tr>
      <tr><th>${L.sexAge}</th><td>${escapeHtml(data.sex || '—')} · ${escapeHtml(data.age || '—')}</td></tr>
      <tr><th>${L.study}</th><td>${escapeHtml(data.studyDesc || '—')}</td></tr>
      <tr><th>${L.series}</th><td>${escapeHtml(data.modality)} · ${escapeHtml(data.seriesDesc || '—')}</td></tr>
      <tr><th>${L.date}</th><td>${escapeHtml(data.studyDate || '—')}</td></tr>
      <tr><th>${L.institution}</th><td>${escapeHtml(institution)}</td></tr>
      <tr><th>${L.physician}</th><td>${escapeHtml(physician)}</td></tr>
    </table>

    <h2>${L.findings}</h2>
    <div class="box">${escapeHtml(data.findings || '—')}</div>

    <h2>${L.impression}</h2>
    <div class="box">${escapeHtml(data.impression || '—')}</div>

    <h2>${L.image}</h2>
    <div class="img-wrap">
      <img src="${data.imageDataUrl}" alt="viewport"/>
    </div>

    <footer>${L.disclaimer}</footer>
  </div>
</body>
</html>`
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function openReportPrintWindow(html: string) {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.open()
  win.document.write(html)
  win.document.close()
  // Give images a moment to load before print dialog
  win.onload = () => {
    try {
      win.focus()
      win.print()
    } catch {
      /* ignore */
    }
  }
  setTimeout(() => {
    try {
      win.focus()
      win.print()
    } catch {
      /* ignore */
    }
  }, 400)
  return true
}

export function downloadReportHtml(html: string, fileName: string) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

export function reportShareText(data: ReportData): string {
  const L = labels[data.lang] || labels.pt
  const patient = data.anonymize ? L.anon : data.patientName
  return [
    L.title,
    `${L.patient}: ${patient}`,
    `${L.study}: ${data.studyDesc || '—'}`,
    `${L.series}: ${data.modality} · ${data.seriesDesc || '—'}`,
    `${L.findings}: ${data.findings || '—'}`,
    `${L.impression}: ${data.impression || '—'}`,
    L.disclaimer,
  ].join('\n')
}
