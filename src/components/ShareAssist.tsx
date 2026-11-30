import { openGmail, openWhatsApp } from '../lib/share'

export type ShareAssistInfo = {
  channel: 'whatsapp' | 'gmail'
  dataUrl: string
  fileName: string
  text: string
  title: string
  copied: boolean
}

type Labels = {
  title: string
  why: string
  stepsWa: string
  stepsGm: string
  pasteHint: string
  downloadAgain: string
  openAgain: string
  close: string
}

export function ShareAssist({
  info,
  labels,
  onClose,
  onDownload,
}: {
  info: ShareAssistInfo
  labels: Labels
  onClose: () => void
  onDownload: () => void
}) {
  const openAgain = () => {
    if (info.channel === 'gmail') openGmail(info.title, info.text)
    else openWhatsApp(info.text)
  }

  return (
    <div className="share-assist-overlay" role="dialog" aria-modal="true" aria-label={labels.title}>
      <div className="share-assist-modal">
        <header className="share-assist-head">
          <h2>{labels.title}</h2>
          <button type="button" className="report-close" onClick={onClose} aria-label={labels.close}>
            ×
          </button>
        </header>
        <div className="share-assist-body">
          <p className="share-assist-why">{labels.why}</p>
          <p className="share-assist-steps">
            {info.channel === 'gmail' ? labels.stepsGm : labels.stepsWa}
          </p>
          {info.copied ? <p className="share-assist-paste">{labels.pasteHint}</p> : null}
          <div className="share-assist-preview">
            <img src={info.dataUrl} alt="" />
          </div>
          <p className="share-assist-file">{info.fileName}</p>
        </div>
        <footer className="share-assist-actions">
          <button type="button" className="primary" onClick={onDownload}>
            {labels.downloadAgain}
          </button>
          <button type="button" onClick={openAgain}>
            {labels.openAgain}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            {labels.close}
          </button>
        </footer>
      </div>
    </div>
  )
}
