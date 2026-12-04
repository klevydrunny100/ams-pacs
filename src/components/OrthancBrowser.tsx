import { useEffect, useRef, useState } from 'react'
import {
  DICOMWEB_PRESETS,
  fetchSeriesDicoms,
  getDicomwebBase,
  getOrthancNodeInfo,
  listSeries,
  probeOrthanc,
  searchStudies,
  setDicomwebBase,
  stowInstances,
  type OrthancNodeInfo,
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
    upload?: string
    uploading?: string
    connect?: string
    presets?: string
    machines?: string
    ae?: string
    dicomPort?: string
    serverIp?: string
    localWarn?: string
    studyDate?: string
    modality?: string
    accession?: string
    anyModality?: string
  }
  lang?: string
}

export function OrthancBrowser({ open, onClose, onLoadSeries, labels, lang = 'pt' }: Props) {
  const [base, setBase] = useState(getDicomwebBase)
  const [probe, setProbe] = useState('')
  const [probeOk, setProbeOk] = useState<boolean | null>(null)
  const [name, setName] = useState('')
  const [pid, setPid] = useState('')
  const [studyDate, setStudyDate] = useState('')
  const [modality, setModality] = useState('')
  const [accession, setAccession] = useState('')
  const [node, setNode] = useState<OrthancNodeInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [studies, setStudies] = useState<OrthancStudyHit[]>([])
  const [expanded, setExpanded] = useState<string | null>(null)
  const [seriesMap, setSeriesMap] = useState<Record<string, OrthancSeriesHit[]>>({})
  const [progress, setProgress] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const autoConnected = useRef(false)

  const connect = async (url: string, autoSearch = true) => {
    const clean = setDicomwebBase(url)
    setBase(clean)
    setBusy(true)
    setError('')
    setProgress('')
    try {
      const r = await probeOrthanc(clean)
      setProbe(r.detail)
      setProbeOk(r.ok)
      if (!r.ok) {
        setStudies([])
        setError(
          lang.startsWith('en')
            ? 'Orthanc not reachable. Start Orthanc on :8042 with DicomWeb, or open http://127.0.0.1:8042/ams/index.html'
            : 'Orthanc inacessível. Arranque o Orthanc em :8042 com DicomWeb, ou abra http://127.0.0.1:8042/ams/index.html',
        )
        return false
      }
      if (autoSearch) {
        void getOrthancNodeInfo(clean).then(setNode)
        const hits = await searchStudies(queryFromFields())
        setStudies(hits)
        setExpanded(null)
        if (!hits.length) setError(labels.empty)
      }
      return true
    } catch (e) {
      setProbeOk(false)
      setError(e instanceof Error ? e.message : 'Falha na ligação')
      setStudies([])
      return false
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!open) {
      autoConnected.current = false
      return
    }
    const initial = getDicomwebBase()
    setBase(initial)
    if (!autoConnected.current) {
      autoConnected.current = true
      void (async () => {
        // Try smart defaults in order until one works
        const candidates = Array.from(
          new Set([
            initial,
            'http://127.0.0.1:8042/dicom-web',
            '/orthanc/dicom-web',
            '/dicom-web',
          ]),
        )
        for (const url of candidates) {
          const ok = await connect(url, true)
          if (ok) return
        }
      })()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  const queryFromFields = () => ({
    patientName: name || undefined,
    patientId: pid || undefined,
    studyDate: studyDate ? studyDate.replaceAll('-', '') : undefined,
    modality: modality || undefined,
    accessionNumber: accession || undefined,
  })

  const runSearch = async (silentEmpty = false) => {
    setBusy(true)
    setError('')
    setProgress('')
    try {
      setDicomwebBase(base)
      void getOrthancNodeInfo(base).then(setNode)
      const hits = await searchStudies(queryFromFields())
      setStudies(hits)
      setExpanded(null)
      if (!hits.length && !silentEmpty) setError(labels.empty)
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
        label: `${study.patientName || study.patientId || 'Paciente'} · ${series.modality} · ${series.seriesDescription || series.seriesNumber}`,
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar série')
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  const uploadStow = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    setError('')
    setProgress(labels.uploading || 'STOW-RS…')
    try {
      setDicomwebBase(base)
      const files = Array.from(list).filter(
        (f) =>
          f.name.toLowerCase().endsWith('.dcm') ||
          f.type === 'application/dicom' ||
          f.type === 'application/octet-stream' ||
          !f.type,
      )
      if (!files.length) throw new Error('Seleccione ficheiros .dcm de teste')
      const result = await stowInstances(files, (done, total) =>
        setProgress(`${labels.uploading || 'STOW'} ${done}/${total}`),
      )
      if (!result.ok) throw new Error(result.detail)
      setProbe(result.detail)
      setProbeOk(true)
      await runSearch(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha no STOW-RS')
    } finally {
      setBusy(false)
      setProgress('')
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const patients = studies.reduce<
    Record<string, { key: string; name: string; id: string; studies: OrthancStudyHit[] }>
  >((acc, st) => {
    const key = `${st.patientId || 'unknown'}|${st.patientName || 'Paciente'}`
    if (!acc[key]) {
      acc[key] = {
        key,
        name: st.patientName || 'Paciente',
        id: st.patientId || '—',
        studies: [],
      }
    }
    acc[key].studies.push(st)
    return acc
  }, {})

  const isEn = lang.startsWith('en')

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

        <section className="orthanc-node" aria-label={labels.machines || 'DICOM'}>
          <strong>{labels.machines}</strong>
          <div className="orthanc-node-grid">
            <div>
              <span>{labels.ae || 'AE Title'}</span>
              <b>{node?.aet || 'AMSORTHANC'}</b>
            </div>
            <div>
              <span>{labels.dicomPort || 'DICOM'}</span>
              <b>{node?.dicomPort || 4242}</b>
            </div>
            <div>
              <span>{labels.serverIp || 'IP'}</span>
              <b>{node?.hostForMachines || '—'}</b>
            </div>
          </div>
          {node?.localhostOnly ? <p className="orthanc-hint">{labels.localWarn}</p> : null}
        </section>

        <div className="orthanc-presets" aria-label={labels.presets || 'Presets'}>
          {DICOMWEB_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={base.replace(/\/$/, '') === p.url.replace(/\/$/, '') ? 'on' : ''}
              disabled={busy}
              onClick={() => void connect(p.url, true)}
            >
              {isEn ? p.labelEn : p.labelPt}
            </button>
          ))}
        </div>

        <label className="orthanc-field">
          <span>{labels.baseUrl}</span>
          <input
            value={base}
            onChange={(e) => setBase(e.target.value)}
            placeholder="http://127.0.0.1:8042/dicom-web"
          />
        </label>
        <div className="orthanc-actions">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void connect(base, true)}
          >
            {labels.connect || labels.test}
          </button>
          <button
            type="button"
            onClick={() => {
              const saved = setDicomwebBase(base)
              void probeOrthanc(saved).then((r) => {
                setProbe(r.detail)
                setProbeOk(r.ok)
              })
            }}
          >
            {labels.save}
          </button>
          {labels.upload ? (
            <>
              <button
                type="button"
                disabled={busy || probeOk === false}
                onClick={() => fileRef.current?.click()}
              >
                {labels.upload}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".dcm,application/dicom"
                multiple
                hidden
                onChange={(e) => void uploadStow(e.target.files)}
              />
            </>
          ) : null}
        </div>
        <div className={`orthanc-probe ${probeOk === true ? 'ok' : probeOk === false ? 'bad' : ''}`}>
          {probe}
        </div>
        <div className="orthanc-search">
          <label>
            <span>{labels.patientName}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span>{labels.patientId}</span>
            <input value={pid} onChange={(e) => setPid(e.target.value)} />
          </label>
          <label>
            <span>{labels.studyDate || 'Data'}</span>
            <input type="date" value={studyDate} onChange={(e) => setStudyDate(e.target.value)} />
          </label>
          <label>
            <span>{labels.modality || 'Modalidade'}</span>
            <select value={modality} onChange={(e) => setModality(e.target.value)}>
              <option value="">{labels.anyModality || 'Todas'}</option>
              {['CT', 'MR', 'CR', 'DX', 'US', 'XA', 'MG', 'PT', 'NM', 'RF', 'OT'].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{labels.accession || 'Accession'}</span>
            <input value={accession} onChange={(e) => setAccession(e.target.value)} />
          </label>
          <button type="button" className="primary" disabled={busy} onClick={() => void runSearch()}>
            {labels.search}
          </button>
        </div>
        {error ? <div className="orthanc-error">{error}</div> : null}
        {progress ? <div className="orthanc-progress">{progress}</div> : null}
        <div className="orthanc-list">
          {Object.values(patients).map((patient) => (
            <div key={patient.key} className="orthanc-patient">
              <div className="orthanc-patient-head">
                <strong>{patient.name}</strong>
                <span>ID {patient.id}</span>
              </div>
              {patient.studies.map((st) => (
                <div key={st.studyInstanceUid} className="orthanc-study">
                  <button
                    type="button"
                    className="orthanc-study-head"
                    onClick={() => void expandStudy(st.studyInstanceUid)}
                  >
                    <strong>
                      {st.modality || '—'} · {st.studyDescription || 'Estudo'}
                    </strong>
                    <span>
                      {st.studyDate || 'sem data'}
                      {st.accessionNumber ? ` · Acc ${st.accessionNumber}` : ''}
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
          ))}
        </div>
      </div>
    </div>
  )
}
