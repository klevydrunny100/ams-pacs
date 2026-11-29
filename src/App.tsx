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

interface Pane {
  seriesId: string
  frameIndex: number
  viewport: ViewportState
  measurements: Measurement[]
}

interface ViewerTab {
  id: string
  patientKey: string
  title: string
  studyId: string
  layout: LayoutId
  panes: Pane[]
  activePane: number
}

const LAYOUTS: { id: LayoutId; cols: number; rows: number; label: string }[] = [
  { id: '1x1', cols: 1, rows: 1, label: '1×1' },
  { id: '1x2', cols: 2, rows: 1, label: '1×2' },
  { id: '2x2', cols: 2, rows: 2, label: '2×2' },
]

function paneCount(layout: LayoutId) {
  const l = LAYOUTS.find((x) => x.id === layout)!
  return l.cols * l.rows
}

function patientKey(s: Study) {
  return `${s.patientId}|${s.patientName}`
}

export default function App() {
  const [studies, setStudies] = useState<Study[]>(() => buildDemoStudies())
  const [selectedPatient, setSelectedPatient] = useState<string>('')
  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(null)
  const [tabs, setTabs] = useState<ViewerTab[]>([])
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('wl')
  const [sync, setSync] = useState(true)
  const [cine, setCine] = useState(false)
  const [showAnnotations, setShowAnnotations] = useState(true)
  const [status, setStatus] = useState('AMS Universal · dados de demonstração')
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const patients = useMemo(() => {
    const map = new Map<string, { key: string; name: string; id: string; studies: Study[] }>()
    for (const s of studies) {
      const key = patientKey(s)
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: displayName(s.patientName),
          id: s.patientId,
          studies: [],
        })
      }
      map.get(key)!.studies.push(s)
    }
    return [...map.values()]
  }, [studies])

  useEffect(() => {
    if (!selectedPatient && patients[0]) {
      setSelectedPatient(patients[0].key)
      setSelectedStudyId(patients[0].studies[0]?.id ?? null)
    }
  }, [patients, selectedPatient])

  const currentPatient = patients.find((p) => p.key === selectedPatient) || patients[0]
  const currentStudies = currentPatient?.studies || []
  const activeTab = tabs.find((t) => t.id === activeTabId) || null
  const activeStudy = studies.find((s) => s.id === activeTab?.studyId) || null

  const buildPanes = (study: Study, layout: LayoutId, preferSeriesId?: string): Pane[] => {
    const count = paneCount(layout)
    return Array.from({ length: count }, (_, i) => {
      const preferred =
        i === 0 && preferSeriesId
          ? study.series.find((s) => s.id === preferSeriesId)
          : undefined
      const series = preferred || study.series[Math.min(i, study.series.length - 1)]
      return {
        seriesId: series.id,
        frameIndex: 0,
        viewport: defaultViewport(series.frames[0]),
        measurements: [],
      }
    })
  }

  const openSeries = (study: Study, seriesId: string, mode: 'replace' | 'new' | 'add' = 'replace') => {
    const key = patientKey(study)
    const existing = tabs.find((t) => t.patientKey === key)

    if (mode === 'new' || !existing) {
      const layout: LayoutId = study.series.length > 1 ? '1x2' : '1x1'
      const tab: ViewerTab = {
        id: crypto.randomUUID(),
        patientKey: key,
        title: `${displayName(study.patientName)} · ${study.modality}`,
        studyId: study.id,
        layout,
        panes: buildPanes(study, layout, seriesId),
        activePane: 0,
      }
      setTabs((prev) => [...prev, tab])
      setActiveTabId(tab.id)
    } else if (mode === 'add') {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== existing.id) return t
          const layout: LayoutId = t.panes.length >= 4 ? '2x2' : t.panes.length >= 2 ? '2x2' : '1x2'
          const series = study.series.find((s) => s.id === seriesId) || study.series[0]
          const nextPanes = [...t.panes]
          if (nextPanes.length < paneCount(layout)) {
            nextPanes.push({
              seriesId: series.id,
              frameIndex: 0,
              viewport: defaultViewport(series.frames[0]),
              measurements: [],
            })
          } else {
            nextPanes[t.activePane] = {
              seriesId: series.id,
              frameIndex: 0,
              viewport: defaultViewport(series.frames[0]),
              measurements: [],
            }
          }
          return { ...t, layout, panes: nextPanes.slice(0, paneCount(layout)), studyId: study.id }
        }),
      )
      setActiveTabId(existing.id)
    } else {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== existing.id) return t
          const series = study.series.find((s) => s.id === seriesId) || study.series[0]
          const panes = t.panes.map((p, i) =>
            i === t.activePane
              ? {
                  seriesId: series.id,
                  frameIndex: 0,
                  viewport: defaultViewport(series.frames[0]),
                  measurements: [],
                }
              : p,
          )
          return { ...t, studyId: study.id, panes }
        }),
      )
      setActiveTabId(existing.id)
    }
    setSelectedPatient(key)
    setSelectedStudyId(study.id)
    setStatus(`${displayName(study.patientName)} · ${study.studyDescription}`)
  }

  const updateActiveTab = (patch: Partial<ViewerTab>) => {
    if (!activeTab) return
    setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, ...patch } : t)))
  }

  const updatePane = (index: number, patch: Partial<Pane>) => {
    if (!activeTab) return
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== activeTab.id) return t
        const panes = t.panes.map((p, i) => {
          if (i === index) return { ...p, ...patch }
          if (!sync) return p
          // Weasis-like sync: shared W/L and matched scroll position
          let next = p
          if (patch.viewport?.wl) {
            next = { ...next, viewport: { ...next.viewport, wl: { ...patch.viewport.wl } } }
          }
          if (typeof patch.frameIndex === 'number') {
            const series = studies
              .find((s) => s.id === t.studyId)
              ?.series.find((s) => s.id === p.seriesId)
            if (series) {
              next = {
                ...next,
                frameIndex: Math.min(series.frames.length - 1, Math.max(0, patch.frameIndex)),
              }
            }
          }
          return next
        })
        return { ...t, panes }
      }),
    )
  }

  useEffect(() => {
    if (!cine || tool !== 'cine' || !activeTab || !activeStudy) return
    const id = window.setInterval(() => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTab.id) return t
          const panes = t.panes.map((p, i) => {
            if (i !== t.activePane) return p
            const series = activeStudy.series.find((s) => s.id === p.seriesId)
            if (!series || series.frames.length < 2) return p
            return { ...p, frameIndex: (p.frameIndex + 1) % series.frames.length }
          })
          return { ...t, panes }
        }),
      )
    }, 120)
    return () => window.clearInterval(id)
  }, [cine, tool, activeTabId, activeStudy])

  const onImport = async (fileList: FileList | null) => {
    if (!fileList?.length) return
    setStatus(`A importar ${fileList.length} ficheiro(s)…`)
    const loaded = await loadDicomFiles([...fileList])
    if (!loaded.length) {
      setStatus('Nenhum DICOM válido (pixel data não comprimido neste protótipo)')
      return
    }
    setStudies((prev) => [...loaded, ...prev])
    setSelectedPatient(patientKey(loaded[0]))
    setSelectedStudyId(loaded[0].id)
    setStatus(`${loaded.length} estudo(s) importado(s)`)
  }

  const exportView = () => {
    const canvas = document.querySelector('.viewport.active canvas') as HTMLCanvasElement | null
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `ams-universal-${Date.now()}.png`
    a.click()
  }

  const activePane = activeTab?.panes[activeTab.activePane]
  const activeSeries = activeStudy?.series.find((s) => s.id === activePane?.seriesId)

  const mouseTools: { id: Tool; label: string; key: string }[] = [
    { id: 'wl', label: 'W/L', key: 'W' },
    { id: 'pan', label: 'Pan', key: 'T' },
    { id: 'zoom', label: 'Zoom', key: 'Z' },
    { id: 'scroll', label: 'Scroll', key: 'S' },
    { id: 'rotate', label: 'Rodar', key: 'R' },
    { id: 'length', label: 'Medir', key: 'M' },
    { id: 'angle', label: 'Ângulo', key: 'A' },
    { id: 'probe', label: 'Probe', key: 'P' },
    { id: 'annotate', label: 'Desenhar', key: 'G' },
    { id: 'cine', label: 'Cine', key: 'C' },
  ]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const map: Record<string, Tool> = {
        w: 'wl',
        t: 'pan',
        z: 'zoom',
        s: 'scroll',
        r: 'rotate',
        m: 'length',
        a: 'angle',
        p: 'probe',
        g: 'annotate',
        c: 'cine',
      }
      const t = map[e.key.toLowerCase()]
      if (t) {
        setTool(t)
        setCine(t === 'cine')
      }
      if (e.key === 'Escape' && activeTab && activePane && activeSeries) {
        updatePane(activeTab.activePane, {
          viewport: defaultViewport(activeSeries.frames[activePane.frameIndex]),
          measurements: [],
        })
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && activeTab) {
        e.preventDefault()
        const delta = e.key === 'ArrowDown' ? 1 : -1
        const pane = activeTab.panes[activeTab.activePane]
        const series = activeStudy?.series.find((s) => s.id === pane.seriesId)
        if (!series) return
        updatePane(activeTab.activePane, {
          frameIndex: Math.min(series.frames.length - 1, Math.max(0, pane.frameIndex + delta)),
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div
      className="weasis-app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        onImport(e.dataTransfer.files)
      }}
      onClick={() => setMenuOpen(null)}
    >
      <header className="menu-bar">
        <div className="app-title">
          <img className="brand-logo" src="/ams-pacs-logo.png" alt="AMS PACS" />
          <div className="brand-copy">
            <strong>
              <span className="ams">AMS</span> <span className="pacs">Universal</span>
            </strong>
            <em>Anytech Medical Service</em>
          </div>
        </div>
        <nav className="menus">
          {[
            {
              id: 'file',
              label: 'Ficheiro',
              items: [
                { label: 'Importar DICOM…', action: () => fileRef.current?.click() },
                { label: 'Exportar vista (PNG)', action: exportView },
                { label: 'Fechar separador', action: () => {
                  if (!activeTab) return
                  setTabs((prev) => {
                    const next = prev.filter((t) => t.id !== activeTab.id)
                    setActiveTabId(next[next.length - 1]?.id ?? null)
                    return next
                  })
                }},
              ],
            },
            {
              id: 'view',
              label: 'Ver',
              items: [
                { label: showAnnotations ? 'Ocultar anotações DICOM' : 'Mostrar anotações DICOM', action: () => setShowAnnotations((v) => !v) },
                { label: sync ? 'Desativar sincronização' : 'Ativar sincronização', action: () => setSync((v) => !v) },
                { label: 'Layout 1×1', action: () => changeLayout('1x1') },
                { label: 'Layout 1×2', action: () => changeLayout('1x2') },
                { label: 'Layout 2×2', action: () => changeLayout('2x2') },
              ],
            },
            {
              id: 'tools',
              label: 'Ferramentas',
              items: mouseTools.map((t) => ({
                label: `${t.label} (${t.key})`,
                action: () => {
                  setTool(t.id)
                  setCine(t.id === 'cine')
                },
              })),
            },
          ].map((menu) => (
            <div key={menu.id} className="menu">
              <button
                className={menuOpen === menu.id ? 'on' : ''}
                onClick={(e) => {
                  e.stopPropagation()
                  setMenuOpen(menuOpen === menu.id ? null : menu.id)
                }}
              >
                {menu.label}
              </button>
              {menuOpen === menu.id && (
                <div className="menu-dropdown" onClick={(e) => e.stopPropagation()}>
                  {menu.items.map((item) => (
                    <button
                      key={item.label}
                      onClick={() => {
                        item.action()
                        setMenuOpen(null)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="status-line">{status}</div>
      </header>

      <div className="toolbar-row">
        <div className="tb-group">
          <button title="Importar DICOM" onClick={() => fileRef.current?.click()}>
            Importar
          </button>
          <button title="Exportar PNG" onClick={exportView} disabled={!activeTab}>
            Exportar
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".dcm,application/dicom,*/*"
            hidden
            onChange={(e) => onImport(e.target.files)}
          />
        </div>

        <div className="tb-group" title="Ação do botão esquerdo do rato">
          {mouseTools.map((t) => (
            <button
              key={t.id}
              className={tool === t.id ? 'on' : ''}
              title={`${t.label} [${t.key}]`}
              onClick={() => {
                setTool(t.id)
                setCine(t.id === 'cine')
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="tb-group">
          {LAYOUTS.map((l) => (
            <button
              key={l.id}
              className={activeTab?.layout === l.id ? 'on' : ''}
              disabled={!activeTab}
              onClick={() => changeLayout(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="tb-group">
          <button className={sync ? 'on' : ''} onClick={() => setSync((v) => !v)} title="Sincronizar W/L">
            Sync
          </button>
          <button
            disabled={!activeTab || !activePane || !activeSeries}
            onClick={() => {
              if (!activeTab || !activePane || !activeSeries) return
              updatePane(activeTab.activePane, {
                viewport: defaultViewport(activeSeries.frames[activePane.frameIndex]),
                measurements: [],
              })
            }}
          >
            Reset
          </button>
          <button
            disabled={!activePane}
            onClick={() =>
              activeTab &&
              activePane &&
              updatePane(activeTab.activePane, {
                viewport: { ...activePane.viewport, invert: !activePane.viewport.invert },
              })
            }
          >
            Invert
          </button>
          <button
            disabled={!activePane}
            onClick={() =>
              activeTab &&
              activePane &&
              updatePane(activeTab.activePane, {
                viewport: {
                  ...activePane.viewport,
                  rotation: (activePane.viewport.rotation + 90) % 360,
                },
              })
            }
          >
            90°
          </button>
          <button
            disabled={!activePane}
            onClick={() =>
              activeTab &&
              activePane &&
              updatePane(activeTab.activePane, {
                viewport: { ...activePane.viewport, hflip: !activePane.viewport.hflip },
              })
            }
          >
            Flip H
          </button>
        </div>

        <div className="tb-group lut">
          {Object.entries(WL_PRESETS).map(([name, wl]) => (
            <button
              key={name}
              disabled={!activePane}
              onClick={() =>
                activeTab &&
                activePane &&
                updatePane(activeTab.activePane, {
                  viewport: { ...activePane.viewport, wl: { ...wl } },
                })
              }
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      <div className="workspace">
        <aside className="dicom-explorer">
          <div className="explorer-head">Explorador DICOM</div>
          <label className="patient-select">
            <span>Paciente</span>
            <select
              value={currentPatient?.key || ''}
              onChange={(e) => {
                setSelectedPatient(e.target.value)
                const p = patients.find((x) => x.key === e.target.value)
                setSelectedStudyId(p?.studies[0]?.id ?? null)
              }}
            >
              {patients.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </label>

          <div className="explorer-body">
            {currentStudies.map((study) => (
              <div
                key={study.id}
                className={`study-block ${selectedStudyId === study.id ? 'selected' : ''}`}
              >
                <button
                  className="study-head"
                  onClick={() => setSelectedStudyId(study.id)}
                  onDoubleClick={() => openSeries(study, study.series[0].id, 'replace')}
                >
                  <strong>
                    {study.modality} · {study.studyDescription}
                  </strong>
                  <span>
                    {formatDicomDate(study.studyDate)} {formatDicomTime(study.studyTime)}
                  </span>
                  <span>{study.accessionNumber || 'sem accession'}</span>
                </button>
                <div className="series-thumbs">
                  {study.series.map((series) => {
                    const mid = series.frames[Math.floor(series.frames.length / 2)]
                    const opened = activeTab?.panes.some((p) => p.seriesId === series.id)
                    return (
                      <button
                        key={series.id}
                        className={`series-thumb ${opened ? 'open' : ''}`}
                        title="Duplo clique: abrir · Arrastar para o viewport"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/ams-series',
                            JSON.stringify({ studyId: study.id, seriesId: series.id }),
                          )
                        }}
                        onClick={() => setSelectedStudyId(study.id)}
                        onDoubleClick={() => openSeries(study, series.id, 'replace')}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          const choice = window.prompt(
                            'Abrir série:\n1 = substituir vista\n2 = novo separador\n3 = adicionar ao layout',
                            '1',
                          )
                          if (choice === '2') openSeries(study, series.id, 'new')
                          else if (choice === '3') openSeries(study, series.id, 'add')
                          else openSeries(study, series.id, 'replace')
                        }}
                      >
                        <SeriesThumb frame={mid} wl={defaultViewport(mid).wl} />
                        <div className="thumb-meta">
                          <strong>
                            {series.modality} S{series.seriesNumber}
                          </strong>
                          <span>{series.seriesDescription}</span>
                        </div>
                        <em className="count">{series.frames.length}</em>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="explorer-foot">
            Arraste uma série para o viewport · Duplo clique para abrir
          </div>
        </aside>

        <section className="main-area">
          <div className="tab-bar">
            {tabs.length === 0 && <div className="tab empty">Nenhum visualizador aberto</div>}
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`tab ${tab.id === activeTabId ? 'on' : ''}`}
                onClick={() => setActiveTabId(tab.id)}
              >
                <span>{tab.title}</span>
                <i
                  onClick={(e) => {
                    e.stopPropagation()
                    setTabs((prev) => {
                      const next = prev.filter((t) => t.id !== tab.id)
                      if (activeTabId === tab.id) setActiveTabId(next[next.length - 1]?.id ?? null)
                      return next
                    })
                  }}
                >
                  ×
                </i>
              </button>
            ))}
          </div>

          {!activeTab || !activeStudy ? (
            <div className="empty-stage">
              <img className="empty-logo" src="/ams-pacs-logo.png" alt="AMS PACS" />
              <h2>AMS Universal</h2>
              <p className="tagline">Cada exame, em foco.</p>
              <p>
                Workstation DICOM profissional. Abra uma série no{' '}
                <strong>DICOM Explorer</strong> (duplo clique ou arrastar) ou importe ficheiros
                locais.
              </p>
              <div className="empty-actions">
                <button
                  className="primary"
                  onClick={() => {
                    const s = currentStudies[0] || studies[0]
                    if (s) openSeries(s, s.series[0].id, 'new')
                  }}
                >
                  Abrir estudo demo
                </button>
                <button onClick={() => fileRef.current?.click()}>Importar DICOM</button>
              </div>
              <ul className="hints">
                <li>Botão esquerdo: ferramenta ativa (padrão W/L)</li>
                <li>Botão do meio: Pan</li>
                <li>Roda: navegar cortes da série</li>
                <li>Botão direito: menu contextual</li>
              </ul>
            </div>
          ) : (
            <div className="viewer-body">
              <div
                className="viewport-grid"
                style={{
                  gridTemplateColumns: `repeat(${LAYOUTS.find((l) => l.id === activeTab.layout)?.cols}, 1fr)`,
                  gridTemplateRows: `repeat(${LAYOUTS.find((l) => l.id === activeTab.layout)?.rows}, 1fr)`,
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const raw = e.dataTransfer.getData('application/ams-series')
                  if (!raw || !activeTab) return
                  const { studyId, seriesId } = JSON.parse(raw) as {
                    studyId: string
                    seriesId: string
                  }
                  const study = studies.find((s) => s.id === studyId)
                  if (!study) return
                  openSeries(study, seriesId, 'replace')
                }}
              >
                {activeTab.panes.map((pane, index) => {
                  const series = activeStudy.series.find((s) => s.id === pane.seriesId)
                  const frame = series?.frames[pane.frameIndex]
                  if (!series || !frame) return <div key={index} className="viewport empty" />
                  return (
                    <Viewport
                      key={`${pane.seriesId}-${index}`}
                      frame={frame}
                      viewport={pane.viewport}
                      tool={tool === 'scroll' ? 'wl' : tool}
                      active={activeTab.activePane === index}
                      measurements={pane.measurements}
                      showAnnotations={showAnnotations}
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
                      onActivate={() => updateActiveTab({ activePane: index })}
                      onViewportChange={(viewport) => updatePane(index, { viewport })}
                      onMeasurementsChange={(measurements) => updatePane(index, { measurements })}
                      onScrollFrame={(delta) => {
                        const next = Math.min(
                          series.frames.length - 1,
                          Math.max(0, pane.frameIndex + delta),
                        )
                        updatePane(index, { frameIndex: next })
                      }}
                      onContextAction={(action) => {
                        if (action === 'reset') {
                          updatePane(index, {
                            viewport: defaultViewport(frame),
                            measurements: [],
                          })
                          return
                        }
                        if (action === 'invert') {
                          updatePane(index, {
                            viewport: { ...pane.viewport, invert: !pane.viewport.invert },
                          })
                          return
                        }
                        setTool(action as Tool)
                      }}
                    />
                  )
                })}
              </div>

              <aside className="mini-tool">
                <div className="mini-head">Mini-tool</div>
                <label>
                  Série
                  <select
                    value={activePane?.seriesId || ''}
                    onChange={(e) => {
                      const series = activeStudy.series.find((s) => s.id === e.target.value)
                      if (!series || !activeTab) return
                      updatePane(activeTab.activePane, {
                        seriesId: series.id,
                        frameIndex: 0,
                        viewport: defaultViewport(series.frames[0]),
                        measurements: [],
                      })
                    }}
                  >
                    {activeStudy.series.map((s) => (
                      <option key={s.id} value={s.id}>
                        S{s.seriesNumber} · {s.seriesDescription}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Imagem
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, (activeSeries?.frames.length || 1) - 1)}
                    value={activePane?.frameIndex || 0}
                    onChange={(e) =>
                      activeTab &&
                      updatePane(activeTab.activePane, { frameIndex: Number(e.target.value) })
                    }
                  />
                  <span>
                    {(activePane?.frameIndex || 0) + 1}/{activeSeries?.frames.length || 0}
                  </span>
                </label>
                <label>
                  Zoom
                  <input
                    type="range"
                    min={20}
                    max={800}
                    value={Math.round((activePane?.viewport.scale || 1) * 100)}
                    onChange={(e) =>
                      activeTab &&
                      activePane &&
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          scale: Number(e.target.value) / 100,
                        },
                      })
                    }
                  />
                </label>
                <div className="meta-block">
                  <div>
                    <span>Paciente</span>
                    <strong>{displayName(activeStudy.patientName)}</strong>
                  </div>
                  <div>
                    <span>Estudo</span>
                    <strong>{activeStudy.studyDescription}</strong>
                  </div>
                  <div>
                    <span>Modalidade</span>
                    <strong>{activeStudy.modality}</strong>
                  </div>
                  <div>
                    <span>Ferramenta</span>
                    <strong>{mouseTools.find((t) => t.id === tool)?.label}</strong>
                  </div>
                </div>
                <p className="note">
                  AMS PACS · Anytech Medical Service. Protótipo de demonstração — não é um
                  dispositivo médico certificado.
                </p>
              </aside>
            </div>
          )}
        </section>
      </div>
    </div>
  )

  function changeLayout(layout: LayoutId) {
    if (!activeTab || !activeStudy) return
    const count = paneCount(layout)
    const panes = [...activeTab.panes]
    while (panes.length < count) {
      const series = activeStudy.series[Math.min(panes.length, activeStudy.series.length - 1)]
      panes.push({
        seriesId: series.id,
        frameIndex: 0,
        viewport: defaultViewport(series.frames[0]),
        measurements: [],
      })
    }
    updateActiveTab({ layout, panes: panes.slice(0, count), activePane: 0 })
  }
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
    const w = 64
    const h = 64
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
