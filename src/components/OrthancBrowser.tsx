import { useEffect, useState } from 'react'
import {
  fetchSeriesDicoms,
  getDicomwebBase,
  listSeries,
  probeOrthanc,
  searchStudies,
  setDicomwebBase,
  type OrthancSeriesHit,
  type OrthancStudyHit,
} from '../lib/orthanc'

interface Props {
  open: boolean
  onClose: () => void
  onLoadSeries: (payload: {
    studyUid: string
    seriesUid: string
    files: File[]
    label: string
  }) => Promise<void> | void
  labels: {
    title: string
    baseUrl: string
    save: string
    test: string
    search: string
    patientName: string
    patientId: string
    close: string
    empty: string
    loading: string
    openSeries: string
    hint: string
  }
}

export function OrthancBrowser({ open, onClose, onLoadSeries, labels }: Props) {
  const [base, setBase] = useState(getDicomwebBase)
  const [probe, setProbe] = useState('')
  const [name, setName] = useState('')
  const [pid, setPid] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [studies, setStudies] = useState<OrthancStudyHit[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [seriesMap, setSeriesMap] = useState<Record<string, OrthancSeriesHit[]>>({})
  const [progress, setProgress] = useState('')

  useEffect(() => {
    if (!open) return
    setBase(getDicomwebBase())
    void probeOrthanc().then((r) => setProbe(r.detail))
  }, [open])

  if (!open) return null

  const runSearch = async () => {
    setBusy(true)
    setError('')
    setProgress('')
    try {
      setDicomwebBase(base)
      const hits = await searchStudies({
        patientName: name || undefined,
        patientId: pid || undefined,
      })
      setStudies(hits)
      setExpanded(null)
      if (!hits.length) setError(labels.empty)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na pesquisa')
      setStudies([])
    } finally {
      setBusy(false)
    }
  }

  const expandStudy = async (uid: string) => {
    if (expanded === uid) {
      setExpanded(null)
      return
    }
    setExpanded(uid)
    if (seriesMap[uid]) return
    setBusy(true)
    setError('')
    try {
      const series = await listSeries(uid)
      setSeriesMap((m) => ({ ...m, [uid]: series }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao listar séries')
    } finally {
      setBusy(false)
    }
  }

  const openSeries = async (study: OrthancStudyHit, series: OrthancSeriesHit) => {
    setBusy(true)
    setError('')
    setProgress(labels.loading)
    try {
      const bufs = await fetchSeriesDicoms(
        study.studyInstanceUid,
        series.seriesInstanceUid,
        (done, total) => setProgress(`${done}/${total}`),
      )
      const files = bufs.map(
        (b) => new File([b.data], b.name, { type: 'application/dicom' }),
      )
      await onLoadSeries({
        studyUid: study.studyInstanceUid,
        seriesUid: series.seriesInstanceUid,
        files,
        label: `${study.patientName} · ${series.modality} · ${series.seriesDescription || series.seriesNumber}`,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar série')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  return (
    <div className="orthanc-overlay" role="dialog" aria-label={labels.title}>
      <div className="orthanc-panel">
        <div className="orthanc-head">
          <strong>{labels.title}</strong>
          <button type="button" onClick={onClose}>
            {labels.close}
          </button>
        </div>
        <p className="orthanc-hint">{labels.hint}</p>
        <label className="orthanc-field">
          <span>{labels.baseUrl}</span>
          <input
            value={base}
            onChange={(e) => setBase(e.target.value)}
            placeholder="/orthanc/dicom-web"
          />
        </label>
        <div className="orthanc-actions">
          <button
            type="button"
            onClick={() => {
              const saved = setDicomwebBase(base)
              void probeOrthanc(saved).then((r) => setProbe(r.detail))
            }}
          >
            {labels.save}
          </button>
          <button
            type="button"
            onClick={() => void probeOrthanc(base).then((r) => setProbe(r.detail))}
          >
            {labels.test}
          </button>
        </div>
        <div className="orthanc-probe">{probe}</div>
        <div className="orthanc-search">
          <label>
            <span>{labels.patientName}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span>{labels.patientId}</span>
            <input value={pid} onChange={(e) => setPid(e.target.value)} />
          </label>
          <button type="button" className="primary" disabled={busy} onClick={() => void runSearch()}>
            {labels.search}
          </button>
        </div>
        {error ? <div className="orthanc-error">{error}</div> : null}
        {progress ? <div className="orthanc-progress">{progress}</div> : null}
        <div className="orthanc-list">
          {studies.map((st) => (
            <div key={st.studyInstanceUid} className="orthanc-study">
              <button type="button" className="orthanc-study-head" onClick={() => void expandStudy(st.studyInstanceUid)}>
                <strong>
                  {st.modality || '—'} · {st.studyDescription || 'Estudo'}
                </strong>
                <span>
                  {st.patientName} ({st.patientId}) · {st.studyDate}
                </span>
              </button>
              {expanded === st.studyInstanceUid && (
                <div className="orthanc-series">
                  {(seriesMap[st.studyInstanceUid] || []).map((se) => (
                    <div key={se.seriesInstanceUid} className="orthanc-series-row">
                      <span>
                        {se.modality} · {se.seriesDescription || `Série ${se.seriesNumber}`}
                        {se.instances ? ` · ${se.instances} img` : ''}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void openSeries(st, se)}
                      >
                        {labels.openSeries}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
