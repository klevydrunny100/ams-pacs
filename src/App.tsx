import { useEffect, useMemo, useRef, useState } from 'react'
import { Viewport } from './components/Viewport'
import { loadDicomFiles } from './lib/dicomLoader'
import { buildDemoStudies } from './lib/phantoms'
import { displayName, formatDicomDate, formatDicomTime } from './lib/render'
import {
  WL_PRESETS,
  defaultViewport,
  type LayoutId,
  type Measurement,
  type Study,
  type Tool,
  type ViewportState,
} from './lib/types'
import './App.css'

type Screen = 'worklist' | 'viewer'

interface Pane {
  seriesId: string
  frameIndex: number
  viewport: ViewportState
  measurements: Measurement[]
}

const LAYOUTS: { id: LayoutId; cols: number; rows: number; label: string }[] = [
  { id: '1x1', cols: 1, rows: 1, label: '1×1' },
  { id: '1x2', cols: 2, rows: 1, label: '1×2' },
  { id: '2x2', cols: 2, rows: 2, label: '2×2' },
]

function paneCount(layout: LayoutId) {
  return LAYOUTS.find((l) => l.id === layout)?.cols! * LAYOUTS.find((l) => l.id === layout)?.rows!
}

export default function App() {
  const [studies, setStudies] = useState<Study[]>(() => buildDemoStudies())
  const [screen, setScreen] = useState<Screen>('worklist')
  const [query, setQuery] = useState('')
  const [modalityFilter, setModalityFilter] = useState('ALL')
  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(null)
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null)
  const [layout, setLayout] = useState<LayoutId>('1x1')
  const [tool, setTool] = useState<Tool>('wl')
  const [activePane, setActivePane] = useState(0)
  const [panes, setPanes] = useState<Pane[]>([])
  const [status, setStatus] = useState('Arquivo local · dados de demonstração')
  const [cine, setCine] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return studies.filter((s) => {
      if (modalityFilter !== 'ALL' && s.modality !== modalityFilter) return false
      if (!q) return true
      return (
        s.patientName.toLowerCase().includes(q) ||
        s.patientId.toLowerCase().includes(q) ||
        s.accessionNumber.toLowerCase().includes(q) ||
        s.studyDescription.toLowerCase().includes(q)
      )
    })
  }, [studies, query, modalityFilter])

  const activeStudy = studies.find((s) => s.id === activeStudyId) || null

  const openStudy = (study: Study, seriesId?: string) => {
    const first = seriesId
      ? study.series.find((s) => s.id === seriesId) || study.series[0]
      : study.series[0]
    if (!first?.frames[0]) return
    const count = paneCount(layout)
    const next: Pane[] = Array.from({ length: count }, (_, i) => {
      const series = study.series[Math.min(i, study.series.length - 1)]
      const frame = series.frames[0]
      return {
        seriesId: series.id,
        frameIndex: 0,
        viewport: defaultViewport(frame),
        measurements: [],
      }
    })
    setActiveStudyId(study.id)
    setSelectedStudyId(study.id)
    setPanes(next)
    setActivePane(0)
    setScreen('viewer')
    setStatus(`${displayName(study.patientName)} · ${study.studyDescription}`)
  }

  useEffect(() => {
    if (!activeStudy) return
    setPanes((prev) => {
      const count = paneCount(layout)
      const next = [...prev]
      while (next.length < count) {
        const series = activeStudy.series[Math.min(next.length, activeStudy.series.length - 1)]
        next.push({
          seriesId: series.id,
          frameIndex: 0,
          viewport: defaultViewport(series.frames[0]),
          measurements: [],
        })
      }
      return next.slice(0, count)
    })
  }, [layout, activeStudyId])

  useEffect(() => {
    if (!cine || tool !== 'cine') return
    const id = window.setInterval(() => {
      setPanes((prev) => {
        const copy = [...prev]
        const pane = copy[activePane]
        if (!pane || !activeStudy) return prev
        const series = activeStudy.series.find((s) => s.id === pane.seriesId)
        if (!series || series.frames.length < 2) return prev
        copy[activePane] = {
          ...pane,
          frameIndex: (pane.frameIndex + 1) % series.frames.length,
        }
        return copy
      })
    }, 120)
    return () => window.clearInterval(id)
  }, [cine, tool, activePane, activeStudy])

  const updatePane = (index: number, patch: Partial<Pane>) => {
    setPanes((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)))
  }

  const activePaneState = panes[activePane]
  const activeSeries = activeStudy?.series.find((s) => s.id === activePaneState?.seriesId)

  const onImport = async (fileList: FileList | null) => {
    if (!fileList?.length) return
    setStatus(`A importar ${fileList.length} ficheiro(s)…`)
    const loaded = await loadDicomFiles([...fileList])
    if (loaded.length === 0) {
      setStatus('Nenhum DICOM válido encontrado (apenas pixel data não comprimido neste protótipo)')
      return
    }
    setStudies((prev) => [...loaded, ...prev])
    setSelectedStudyId(loaded[0].id)
    setStatus(`${loaded.length} estudo(s) importado(s) do disco local`)
    setScreen('worklist')
  }

  const tools: { id: Tool; label: string; hint: string }[] = [
    { id: 'wl', label: 'W/L', hint: 'Arrastar para janela/nível' },
    { id: 'zoom', label: 'Zoom', hint: 'Arrastar verticalmente' },
    { id: 'pan', label: 'Pan', hint: 'Arrastar para deslocar' },
    { id: 'probe', label: 'Probe', hint: 'Valor HU / intensidade' },
    { id: 'length', label: 'Distância', hint: 'Dois cliques' },
    { id: 'angle', label: 'Ângulo', hint: 'Três pontos' },
    { id: 'annotate', label: 'Texto', hint: 'Anotação' },
    { id: 'cine', label: 'Cine', hint: 'Reproduzir série' },
  ]

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand" onClick={() => setScreen('worklist')} role="button" tabIndex={0}>
          <div className="brand-mark">AMS</div>
          <div className="brand-text">
            <strong>UNIVERSAL</strong>
            <span>PACS Viewer</span>
          </div>
        </div>
        <nav className="top-nav">
          <button className={screen === 'worklist' ? 'on' : ''} onClick={() => setScreen('worklist')}>
            Worklist
          </button>
          <button
            className={screen === 'viewer' ? 'on' : ''}
            disabled={!activeStudy}
            onClick={() => activeStudy && setScreen('viewer')}
          >
            Visualizador
          </button>
        </nav>
        <div className="top-actions">
          <button className="ghost" onClick={() => fileRef.current?.click()}>
            Importar DICOM
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".dcm,application/dicom,*/*"
            hidden
            onChange={(e) => onImport(e.target.files)}
          />
          <div className="status-pill">{status}</div>
        </div>
      </header>

      {screen === 'worklist' ? (
        <main
          className="worklist"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            onImport(e.dataTransfer.files)
          }}
        >
          <section className="hero-panel">
            <div>
              <p className="eyebrow">AMS UNIVERSAL</p>
              <h1>Workstation diagnóstica para estudos DICOM</h1>
              <p className="lede">
                Consulte a worklist, abra exames de demonstração ou importe ficheiros DICOM locais.
                Ferramentas de W/L, zoom, pan, medidas e layouts multi-viewport incluídas.
              </p>
            </div>
            <div className="hero-stats">
              <div>
                <strong>{studies.length}</strong>
                <span>estudos</span>
              </div>
              <div>
                <strong>{studies.reduce((n, s) => n + s.series.reduce((a, se) => a + se.frames.length, 0), 0)}</strong>
                <span>imagens</span>
              </div>
              <div>
                <strong>4</strong>
                <span>modalidades demo</span>
              </div>
            </div>
          </section>

          <section className="filters">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar paciente, ID, accession…"
            />
            <select value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value)}>
              <option value="ALL">Todas modalidades</option>
              <option value="CT">CT</option>
              <option value="MR">MR</option>
              <option value="CR">CR/DX</option>
              <option value="US">US</option>
            </select>
            <button className="ghost" onClick={() => fileRef.current?.click()}>
              Arrastar DICOM para aqui
            </button>
          </section>

          <section className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>ID</th>
                  <th>Modalidade</th>
                  <th>Descrição</th>
                  <th>Data</th>
                  <th>Accession</th>
                  <th>Séries</th>
                  <th>Origem</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr
                    key={s.id}
                    className={selectedStudyId === s.id ? 'selected' : ''}
                    onClick={() => setSelectedStudyId(s.id)}
                    onDoubleClick={() => openStudy(s)}
                  >
                    <td>
                      <div className="patient-cell">
                        <strong>{displayName(s.patientName)}</strong>
                        <span>
                          {s.patientSex} · {s.patientAge || '—'}
                        </span>
                      </div>
                    </td>
                    <td>{s.patientId}</td>
                    <td>
                      <span className={`mod mod-${s.modality}`}>{s.modality}</span>
                    </td>
                    <td>{s.studyDescription}</td>
                    <td>
                      {formatDicomDate(s.studyDate)}
                      <div className="muted">{formatDicomTime(s.studyTime)}</div>
                    </td>
                    <td>{s.accessionNumber || '—'}</td>
                    <td>{s.series.length}</td>
                    <td>{s.source === 'demo' ? 'Demo' : 'Local'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="worklist-footer">
            <div>
              {selectedStudyId
                ? `Selecionado: ${displayName(studies.find((s) => s.id === selectedStudyId)?.patientName || '')}`
                : 'Selecione um estudo e clique Abrir, ou faça duplo clique.'}
            </div>
            <button
              className="primary"
              disabled={!selectedStudyId}
              onClick={() => {
                const s = studies.find((x) => x.id === selectedStudyId)
                if (s) openStudy(s)
              }}
            >
              Abrir no visualizador
            </button>
          </footer>
        </main>
      ) : (
        <main className="viewer">
          <aside className="series-rail">
            <div className="rail-head">
              <strong>Séries</strong>
              <span>{activeStudy?.series.length ?? 0}</span>
            </div>
            <div className="series-list">
              {activeStudy?.series.map((series) => {
                const thumb = series.frames[Math.floor(series.frames.length / 2)]
                const selected = activePaneState?.seriesId === series.id
                return (
                  <button
                    key={series.id}
                    className={`series-card ${selected ? 'on' : ''}`}
                    onClick={() => {
                      if (!activePaneState) return
                      updatePane(activePane, {
                        seriesId: series.id,
                        frameIndex: 0,
                        viewport: defaultViewport(series.frames[0]),
                        measurements: [],
                      })
                    }}
                  >
                    <SeriesThumb frame={thumb} wl={defaultViewport(thumb).wl} />
                    <div>
                      <strong>
                        {series.modality} · S{series.seriesNumber}
                      </strong>
                      <span>{series.seriesDescription}</span>
                      <em>{series.frames.length} imgs</em>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>

          <section className="viewer-stage">
            <div className="toolbar">
              <div className="tool-group">
                {tools.map((t) => (
                  <button
                    key={t.id}
                    title={t.hint}
                    className={tool === t.id ? 'on' : ''}
                    onClick={() => {
                      setTool(t.id)
                      setCine(t.id === 'cine')
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="tool-group">
                {LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    className={layout === l.id ? 'on' : ''}
                    onClick={() => setLayout(l.id)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <div className="tool-group presets">
                {Object.entries(WL_PRESETS).map(([name, wl]) => (
                  <button
                    key={name}
                    onClick={() =>
                      activePaneState &&
                      updatePane(activePane, {
                        viewport: { ...activePaneState.viewport, wl: { ...wl } },
                      })
                    }
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="tool-group">
                <button
                  onClick={() =>
                    activePaneState &&
                    updatePane(activePane, {
                      viewport: {
                        ...activePaneState.viewport,
                        invert: !activePaneState.viewport.invert,
                      },
                    })
                  }
                >
                  Invert
                </button>
                <button
                  onClick={() =>
                    activePaneState &&
                    updatePane(activePane, {
                      viewport: {
                        ...activePaneState.viewport,
                        rotation: (activePaneState.viewport.rotation + 90) % 360,
                      },
                    })
                  }
                >
                  Rodar
                </button>
                <button
                  onClick={() =>
                    activePaneState &&
                    updatePane(activePane, {
                      viewport: {
                        ...activePaneState.viewport,
                        hflip: !activePaneState.viewport.hflip,
                      },
                    })
                  }
                >
                  Flip H
                </button>
                <button
                  onClick={() =>
                    activePaneState &&
                    updatePane(activePane, {
                      viewport: {
                        ...activePaneState.viewport,
                        vflip: !activePaneState.viewport.vflip,
                      },
                    })
                  }
                >
                  Flip V
                </button>
                <button
                  onClick={() => {
                    if (!activeSeries) return
                    updatePane(activePane, {
                      viewport: defaultViewport(activeSeries.frames[activePaneState.frameIndex]),
                      measurements: [],
                    })
                  }}
                >
                  Reset
                </button>
                <button
                  onClick={() =>
                    activePaneState && updatePane(activePane, { measurements: [] })
                  }
                >
                  Limpar medidas
                </button>
              </div>
            </div>

            <div
              className="viewport-grid"
              style={{
                gridTemplateColumns: `repeat(${LAYOUTS.find((l) => l.id === layout)?.cols}, 1fr)`,
                gridTemplateRows: `repeat(${LAYOUTS.find((l) => l.id === layout)?.rows}, 1fr)`,
              }}
            >
              {panes.map((pane, index) => {
                const series = activeStudy?.series.find((s) => s.id === pane.seriesId)
                const frame = series?.frames[pane.frameIndex]
                if (!series || !frame || !activeStudy) return <div key={index} className="viewport empty" />
                return (
                  <Viewport
                    key={`${pane.seriesId}-${index}`}
                    frame={frame}
                    viewport={pane.viewport}
                    tool={tool}
                    active={activePane === index}
                    measurements={pane.measurements}
                    overlay={{
                      patientName: displayName(activeStudy.patientName),
                      patientId: activeStudy.patientId,
                      sex: activeStudy.patientSex,
                      age: activeStudy.patientAge,
                      studyDesc: activeStudy.studyDescription,
                      seriesDesc: series.seriesDescription,
                      modality: series.modality,
                      date: `${formatDicomDate(activeStudy.studyDate)} ${formatDicomTime(activeStudy.studyTime)}`,
                      institution: activeStudy.institution,
                      index: pane.frameIndex + 1,
                      total: series.frames.length,
                    }}
                    onActivate={() => setActivePane(index)}
                    onViewportChange={(viewport) => updatePane(index, { viewport })}
                    onMeasurementsChange={(measurements) => updatePane(index, { measurements })}
                    onScrollFrame={(delta) => {
                      const next = Math.min(
                        series.frames.length - 1,
                        Math.max(0, pane.frameIndex + delta),
                      )
                      updatePane(index, { frameIndex: next })
                    }}
                  />
                )
              })}
            </div>

            <div className="filmstrip">
              {activeSeries?.frames.map((frame, i) => (
                <button
                  key={frame.id}
                  className={i === activePaneState?.frameIndex ? 'on' : ''}
                  onClick={() => updatePane(activePane, { frameIndex: i })}
                >
                  <SeriesThumb frame={frame} wl={activePaneState?.viewport.wl || defaultViewport(frame).wl} />
                  <span>{i + 1}</span>
                </button>
              ))}
            </div>
          </section>

          <aside className="info-rail">
            <div className="rail-head">
              <strong>Estudo</strong>
            </div>
            {activeStudy && (
              <dl className="meta">
                <div>
                  <dt>Paciente</dt>
                  <dd>{displayName(activeStudy.patientName)}</dd>
                </div>
                <div>
                  <dt>ID</dt>
                  <dd>{activeStudy.patientId}</dd>
                </div>
                <div>
                  <dt>Sexo / Idade</dt>
                  <dd>
                    {activeStudy.patientSex} / {activeStudy.patientAge || '—'}
                  </dd>
                </div>
                <div>
                  <dt>Exame</dt>
                  <dd>{activeStudy.studyDescription}</dd>
                </div>
                <div>
                  <dt>Modalidade</dt>
                  <dd>{activeStudy.modality}</dd>
                </div>
                <div>
                  <dt>Data</dt>
                  <dd>
                    {formatDicomDate(activeStudy.studyDate)} {formatDicomTime(activeStudy.studyTime)}
                  </dd>
                </div>
                <div>
                  <dt>Accession</dt>
                  <dd>{activeStudy.accessionNumber || '—'}</dd>
                </div>
                <div>
                  <dt>Médico</dt>
                  <dd>{activeStudy.referringPhysician || '—'}</dd>
                </div>
                <div>
                  <dt>Instituição</dt>
                  <dd>{activeStudy.institution}</dd>
                </div>
                <div>
                  <dt>Ferramenta</dt>
                  <dd>{tools.find((t) => t.id === tool)?.label}</dd>
                </div>
              </dl>
            )}
            <div className="hint-box">
              <strong>Atalhos</strong>
              <p>Scroll: navegar cortes · Ctrl+scroll: zoom · Arrastar com W/L ativo: janela/nível</p>
              <p className="note">
                Dados demo sintéticos para CT/MR/CR/US. Importação DICOM local suporta pixel data não comprimido
                (Explicit VR Little Endian típico).
              </p>
            </div>
            <button className="ghost full" onClick={() => setScreen('worklist')}>
              Voltar à worklist
            </button>
          </aside>
        </main>
      )}
    </div>
  )
}

function SeriesThumb({
  frame,
  wl,
}: {
  frame: { rows: number; columns: number; pixels: Float32Array }
  wl: { width: number; center: number }
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = 72
    const h = 72
    canvas.width = w
    canvas.height = h
    const img = ctx.createImageData(w, h)
    const yMin = wl.center - wl.width / 2
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.floor((x / w) * frame.columns)
        const sy = Math.floor((y / h) * frame.rows)
        const v = frame.pixels[sy * frame.columns + sx]
        let g = ((v - yMin) / wl.width) * 255
        g = Math.max(0, Math.min(255, g))
        const i = (y * w + x) * 4
        img.data[i] = g
        img.data[i + 1] = g
        img.data[i + 2] = g
        img.data[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [frame, wl])
  return <canvas ref={ref} className="thumb" />
}
