/** Export the composed view canvas to a downloadable PDF (A4 landscape). */
export async function downloadViewPdf(opts: {
  canvas: HTMLCanvasElement
  fileName: string
  title: string
  lines: string[]
}) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  })
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const margin = 10
  const headerH = 8
  const lineH = 4.2
  const footerH = Math.max(14, opts.lines.length * lineH + 6)
  const imgMaxW = pageW - margin * 2
  const imgMaxH = pageH - margin * 2 - headerH - footerH - 4

  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(12)
  pdf.text(opts.title || 'AMS PACS', margin, margin + 4)

  const dataUrl = opts.canvas.toDataURL('image/png')
  const imgW = opts.canvas.width || 1
  const imgH = opts.canvas.height || 1
  const scale = Math.min(imgMaxW / imgW, imgMaxH / imgH)
  const drawW = imgW * scale
  const drawH = imgH * scale
  const x = margin + (imgMaxW - drawW) / 2
  const y = margin + headerH + 2
  pdf.addImage(dataUrl, 'PNG', x, y, drawW, drawH)

  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(9)
  let ty = y + drawH + 6
  for (const line of opts.lines) {
    pdf.text(line, margin, ty, { maxWidth: pageW - margin * 2 })
    ty += lineH
  }

  const name = opts.fileName.endsWith('.pdf') ? opts.fileName : `${opts.fileName}.pdf`
  pdf.save(name)
}
