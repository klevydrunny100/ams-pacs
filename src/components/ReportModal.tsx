import { useState } from 'react'
import {
  buildReportHtml,
  downloadReportHtml,
  openReportPrintWindow,
  reportShareText,
  type ReportData,
} from '../lib/report'
import { shareViaChannel } from '../lib/share'

interface Labels {
  title: string
  findings: string
  impression: string
  physician: string
  print: string
  download: string
  shareWhatsApp: string
  shareGmail: string
  close: string
  findingsPlaceholder: string
  impressionPlaceholder: string
}

interface Props {
  open: boolean
  data: Omit<ReportData, 'findings' | 'impression' | 'physician'>
  labels: Labels
  onClose: () => void
  onStatus: (kind: 'printed' | 'saved' | 'shared' | 'opened' | 'cancelled') => void
}

export function ReportModal({ open, data, labels, onClose, onStatus }: Props) {
  const [findings, setFindings] = useState('')
  const [impression, setImpression] = useState('')
  const [physician, setPhysician] = useState(data.anonymize ? '' : '')

  if (!open) return null

  const full = (): ReportData => ({
    ...data,
    findings,
    impression,
    physician,
  })

  const makeHtml = () => buildReportHtml(full())

  return (
    <div className="report-overlay" role="dialog" aria-modal="true" aria-label={labels.title}>
      <div className="report-modal">
        <header className="report-head">
          <h2>{labels.title}</h2>
          <button type="button" className="report-close" onClick={onClose} aria-label={labels.close}>
            ×
          </button>
        </header>

        <div className="report-body">
          <div className="report-meta">
            <div>
              <span>Paciente</span>
              <strong>{data.anonymize ? '—' : data.patientName}</strong>
            </div>
            <div>
              <span>Estudo</span>
              <strong>{data.studyDesc || '—'}</strong>
            </div>
            <div>
              <span>Série</span>
              <strong>
                {data.modality} · {data.seriesDesc || '—'}
              </strong>
            </div>
          </div>

          <div className="report-image">
            <img src={data.imageDataUrl} alt="" />
          </div>

          <label>
            {labels.physician}
            <input
              value={physician}
              onChange={(e) => setPhysician(e.target.value)}
              placeholder="Dr. …"
            />
          </label>

          <label>
            {labels.findings}
            <textarea
              rows={5}
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              placeholder={labels.findingsPlaceholder}
            />
          </label>

          <label>
            {labels.impression}
            <textarea
              rows={3}
              value={impression}
              onChange={(e) => setImpression(e.target.value)}
              placeholder={labels.impressionPlaceholder}
            />
          </label>
        </div>

        <footer className="report-actions">
          <button
            type="button"
            className="primary"
            onClick={() => {
              const ok = openReportPrintWindow(makeHtml())
              if (ok) {
                onStatus('printed')
                onClose()
              }
            }}
          >
            {labels.print}
          </button>
          <button
            type="button"
            onClick={() => {
              downloadReportHtml(
                makeHtml(),
                `ams-pacs-relatorio-${Date.now()}.html`,
              )
              onStatus('saved')
            }}
          >
            {labels.download}
          </button>
          <button
            type="button"
            onClick={async () => {
              const report = full()
              const text = reportShareText(report)
              const img = new Image()
              img.src = data.imageDataUrl
              await img.decode().catch(() => null)
              const canvas = document.createElement('canvas')
              canvas.width = img.naturalWidth || 800
              canvas.height = img.naturalHeight || 600
              canvas.getContext('2d')?.drawImage(img, 0, 0)
              const result = await shareViaChannel('whatsapp', {
                title: labels.title,
                text,
                fileName: `ams-pacs-relatorio-${Date.now()}.png`,
                canvas,
              })
              if (result === 'cancelled') onStatus('cancelled')
              else {
                onStatus(result === 'shared' ? 'shared' : 'opened')
                onClose()
              }
            }}
          >
            {labels.shareWhatsApp}
          </button>
          <button
            type="button"
            onClick={async () => {
              const report = full()
              const text = reportShareText(report)
              const img = new Image()
              img.src = data.imageDataUrl
              await img.decode().catch(() => null)
              const canvas = document.createElement('canvas')
              canvas.width = img.naturalWidth || 800
              canvas.height = img.naturalHeight || 600
              canvas.getContext('2d')?.drawImage(img, 0, 0)
              const result = await shareViaChannel('gmail', {
                title: labels.title,
                text,
                fileName: `ams-pacs-relatorio-${Date.now()}.png`,
                canvas,
              })
              if (result === 'cancelled') onStatus('cancelled')
              else {
                onStatus(result === 'shared' ? 'shared' : 'opened')
                onClose()
              }
            }}
          >
            {labels.shareGmail}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            {labels.close}
          </button>
        </footer>
      </div>
    </div>
  )
}
