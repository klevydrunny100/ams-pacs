import {
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { AssistantPanel } from './components/AssistantPanel'
import { OrthancBrowser } from './components/OrthancBrowser'
import { ReportModal } from './components/ReportModal'
import { IconBtn } from './components/TbIcon'
import { Viewport } from './components/Viewport'
import { loadDicomFiles } from './lib/dicomLoader'
import {
  fetchSeriesDicoms,
  listSeries,
  resolveOrthancLink,
  setDicomwebBase,
} from './lib/orthanc'
import {
  LANGS,
  detectLang,
  langLabel,
  t,
  type Lang,
  type MsgKey,
} from './lib/i18n'
import { buildDemoStudies } from './lib/phantoms'
import { buildHistogram, displayName, formatDicomDate, formatDicomTime } from './lib/render'
import { buildShareText, composeShareCanvas, shareCaptionLines } from './lib/share'
import {
  buildVolume,
  canOpenMpr,
  defaultMprIndices,
  extractPlane,
  findMprCapable,
  planeCount,
  resolveMprAcrossStudies,
  resolveMprSeries,
  type MprPlane,
  type MprVolume,
} from './lib/mpr'
import {
  WL_PRESETS,
  defaultViewport,
  type LayoutId,
  type Measurement,
  type MprProjection,
  type Series,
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
  mprPlane?: MprPlane
  /** Calibrated pixel spacing override [rowMm, colMm] */
  spacingOverride?: [number, number]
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
  { id: '1x3', cols: 3, rows: 1, label: '1×3' },
  { id: '2x2', cols: 2, rows: 2, label: '2×2' },
  { id: '2x3', cols: 3, rows: 2, label: '2×3' },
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
  const [showMeasures, setShowMeasures] = useState(true)
  const [showRulers, setShowRulers] = useState(true)
  const [showRefLines, setShowRefLines] = useState(true)
  const [lang, setLang] = useState<Lang>(() => detectLang())
  const [status, setStatus] = useState(() => t(detectLang(), 'statusDemo'))
  const [menuOpen, setMenuOpen] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [explorerOpen, setExplorerOpen] = useState(true)
  const [sideOpen, setSideOpen] = useState(true)
  const [infoOpen, setInfoOpen] = useState(false)
  const [cineFps, setCineFps] = useState(8)
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null)
  const DEFAULT_UI_ZOOM = 1
  const [uiZoom, setUiZoom] = useState(() => {
    try {
      const raw = Number(localStorage.getItem('ams.uiZoom'))
      // Restore previous defaults forced by earlier experiments
      if (raw === 1.15 || raw === 1.35) {
        localStorage.setItem('ams.uiZoom', String(DEFAULT_UI_ZOOM))
        return DEFAULT_UI_ZOOM
      }
      if (Number.isFinite(raw) && raw >= 0.75 && raw <= 1.75) return raw
    } catch {
      /* ignore */
    }
    return DEFAULT_UI_ZOOM
  })
  const [tbMenu, setTbMenu] = useState<string | null>(null)
  const [shareAnon, setShareAnon] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportImage, setReportImage] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [phoneUi, setPhoneUi] = useState(false)
  const [mprVolume, setMprVolume] = useState<MprVolume | null>(null)
  const [mprPlane, setMprPlane] = useState<MprPlane>('axial')
  const [mprIndices, setMprIndices] = useState({ axial: 0, sagittal: 0, coronal: 0 })
  const [mprProjection, setMprProjection] = useState<MprProjection>('thin')
  const [mprSlabHalf, setMprSlabHalf] = useState(2)
  const [orthancOpen, setOrthancOpen] = useState(false)
  const orthancDeepLinkDone = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  const tr = (key: MsgKey, vars?: Record<string, string | number>) => t(lang, key, vars)

  const UI_ZOOM_STEPS = [0.85, 1, 1.1, 1.25, 1.4, 1.55, 1.7]

  const applyUiZoom = (next: number) => {
    const clamped = Math.max(0.75, Math.min(1.75, Math.round(next * 100) / 100))
    setUiZoom(clamped)
    try {
      localStorage.setItem('ams.uiZoom', String(clamped))
    } catch {
      /* ignore */
    }
  }

  const bumpUiZoom = (dir: 1 | -1) => {
    const idx = UI_ZOOM_STEPS.reduce(
      (best, step, i) => (Math.abs(step - uiZoom) < Math.abs(UI_ZOOM_STEPS[best] - uiZoom) ? i : best),
      0,
    )
    const next = UI_ZOOM_STEPS[Math.max(0, Math.min(UI_ZOOM_STEPS.length - 1, idx + dir))]
    applyUiZoom(next)
  }

  const setLanguage = (next: Lang) => {
    setLang(next)
    try {
      localStorage.setItem('ams.lang', next)
    } catch {
      /* ignore */
    }
    document.documentElement.lang =
      next === 'zh' ? 'zh-CN' : next === 'pt' ? 'pt' : next
    setStatus(t(next, 'langChanged', { lang: langLabel(next) }))
  }

  useEffect(() => {
    document.documentElement.lang =
      lang === 'zh' ? 'zh-CN' : lang === 'pt' ? 'pt' : lang
  }, [lang])

  useEffect(() => {
    const root = document.documentElement
    const mq = window.matchMedia('(max-width: 720px)')
    const apply = () => {
      const ios =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
      root.classList.toggle('is-ios', ios)
      root.classList.toggle('is-standalone', standalone)
      const phone = mq.matches || ios || standalone
      setPhoneUi(phone)
      if (phone) {
        setExplorerOpen(false)
        setSideOpen(false)
        setInfoOpen(false)
        applyUiZoom(1)
        setMobileNav(false)
      }
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        bumpUiZoom(1)
      } else if (e.key === '-') {
        e.preventDefault()
        bumpUiZoom(-1)
      } else if (e.key === '0') {
        e.preventDefault()
        applyUiZoom(DEFAULT_UI_ZOOM)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [uiZoom])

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
    setMprVolume(null)
    const key = patientKey(study)
    const existing = tabs.find((t) => t.patientKey === key)

    if (mode === 'new' || !existing) {
      // Always start 1×1 — avoids empty side pane looking like a “broken” image
      const layout: LayoutId = '1x1'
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
        const source = t.panes[index]
        const mprActive = Boolean(source?.mprPlane)
        const panes = t.panes.map((p, i) => {
          if (i === index) return { ...p, ...patch }
          if (!sync) return p
          // Weasis-like sync: shared W/L and matched scroll (not across MPR planes)
          let next = p
          if (patch.viewport?.wl) {
            next = { ...next, viewport: { ...next.viewport, wl: { ...patch.viewport.wl } } }
          }
          if (typeof patch.frameIndex === 'number' && !mprActive && !p.mprPlane) {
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

  const launchMpr = (
    study: Study,
    hostSeries: Series,
    volumeSeries: Series,
    existingTabId?: string | null,
  ) => {
    const volume = buildVolume(volumeSeries, 0)
    const indices = defaultMprIndices(volume)
    const labels = {
      axial: tr('planeAxial'),
      sagittal: tr('planeSagittal'),
      coronal: tr('planeCoronal'),
    }
    const narrow =
      phoneUi ||
      (typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches)

    setMprVolume(volume)
    setMprIndices(indices)
    setMprPlane('axial')
    setTool('scroll')
    setCine(false)
    setTbMenu(null)
    setSelectedPatient(patientKey(study))
    setSelectedStudyId(study.id)

    const makePane = (plane: MprPlane): Pane => {
      const frame = extractPlane(volume, plane, indices[plane])
      return {
        seriesId: hostSeries.id,
        frameIndex: indices[plane],
        viewport: defaultViewport(frame),
        measurements: [],
        mprPlane: plane,
      }
    }

    // MedDream-style: 2×2 on desktop/tablet; phone keeps single plane + switcher
    const layout: LayoutId = narrow ? '1x1' : '2x2'
    const panes = narrow
      ? [makePane('axial')]
      : ([
          makePane('axial'),
          makePane('sagittal'),
          makePane('coronal'),
          makePane('axial'),
        ] as Pane[])

    if (existingTabId) {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === existingTabId
            ? {
                ...t,
                studyId: study.id,
                patientKey: patientKey(study),
                title: `${displayName(study.patientName)} · ${study.modality}`,
                layout,
                panes,
                activePane: 0,
              }
            : t,
        ),
      )
      setActiveTabId(existingTabId)
    } else {
      const tab: ViewerTab = {
        id: crypto.randomUUID(),
        patientKey: patientKey(study),
        title: `${displayName(study.patientName)} · ${study.modality}`,
        studyId: study.id,
        layout,
        panes,
        activePane: 0,
      }
      setTabs((prev) => [...prev, tab])
      setActiveTabId(tab.id)
    }

    setStatus(
      narrow
        ? `${tr('mprOpened')} · ${labels.axial}`
        : `${tr('mprOpened')} · ${labels.axial}/${labels.sagittal}/${labels.coronal}`,
    )
  }

  const persistVolumeOnStudy = (study: Study, host: Series, volume: Series) => {
    if (volume.frames.length <= (host.frames.length || 0)) return
    setStudies((prev) =>
      prev.map((st) => {
        if (st.id !== study.id) return st
        const others = st.series.filter((s) => s.id !== host.id)
        return {
          ...st,
          series: [{ ...host, id: host.id, frames: volume.frames }, ...others],
        }
      }),
    )
  }

  const openMpr = () => {
    if (mprVolume) {
      exitMpr()
      return
    }

    // Prefer the study currently on screen (imported or demo) — never auto-open Demo here.
    if (activeStudy) {
      const host = activeSeries || activeStudy.series[0]
      if (host) {
        const source =
          resolveMprSeries(activeStudy, host) ||
          resolveMprAcrossStudies(studies, activeStudy, host)
        if (source && source.frames.length >= 2) {
          persistVolumeOnStudy(activeStudy, host, source)
          launchMpr(
            activeStudy,
            { ...host, frames: source.frames },
            source,
            activeTabId,
          )
          return
        }
      }
      // Another series in the same open study may already be a stack
      const inStudy = findMprCapable([activeStudy])
      if (inStudy) {
        persistVolumeOnStudy(inStudy.study, inStudy.hostSeries, inStudy.volumeSeries)
        launchMpr(inStudy.study, inStudy.hostSeries, inStudy.volumeSeries, activeTabId)
        return
      }
      // Fragmented local imports (1 file = 1 study) — merge across locals only
      const localCapable = findMprCapable(studies.filter((s) => s.source === 'local'))
      if (localCapable) {
        persistVolumeOnStudy(
          localCapable.study,
          localCapable.hostSeries,
          localCapable.volumeSeries,
        )
        launchMpr(
          localCapable.study,
          localCapable.hostSeries,
          localCapable.volumeSeries,
          null,
        )
        return
      }
      setStatus(tr('mprNeedVolume'))
      return
    }

    setStatus(tr('mprNeedVolume'))
  }

  /** Mini-tool / Imagem: advance the active MPR plane across all panes of that plane. */
  const setActiveImageIndex = (next: number) => {
    if (!activeTab || !activePane) return
    if (activePane.mprPlane && mprVolume) {
      const plane = activePane.mprPlane
      const maxIdx = Math.max(0, planeCount(mprVolume, plane) - 1)
      const clamped = Math.min(maxIdx, Math.max(0, next))
      setMprIndices((prev) => ({ ...prev, [plane]: clamped }))
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTab.id) return t
          return {
            ...t,
            panes: t.panes.map((p) =>
              p.mprPlane === plane ? { ...p, frameIndex: clamped } : p,
            ),
          }
        }),
      )
      return
    }
    updatePane(activeTab.activePane, { frameIndex: next })
  }

  const openDemo3d = () => {
    // Prefer a built-in multi-slice phantom, not a thin imported single-frame study
    const phantom =
      findMprCapable(studies.filter((s) => s.source === 'demo')) || findMprCapable(studies)
    if (!phantom) {
      setStatus(tr('mprNeedVolume'))
      return
    }
    launchMpr(phantom.study, phantom.hostSeries, phantom.volumeSeries, null)
  }

  const switchMprPlane = (plane: MprPlane) => {
    if (!mprVolume || !activeTab || !activeSeries) return
    setMprPlane(plane)
    const idx = mprIndices[plane]
    const frame = extractPlane(mprVolume, plane, idx)
    const base = defaultViewport(frame)
    updateActiveTab({
      layout: '1x1',
      panes: [
        {
          seriesId: activeSeries.id,
          frameIndex: idx,
          viewport: {
            ...base,
            wl: activePane?.viewport.wl ?? base.wl,
            invert: activePane?.viewport.invert ?? base.invert,
          },
          measurements: [],
          mprPlane: plane,
        },
      ],
      activePane: 0,
    })
  }

  const exitMpr = () => {
    if (!activeTab || !activeStudy || !activeSeries) {
      setMprVolume(null)
      return
    }
    setMprVolume(null)
    const frame =
      activeSeries.frames[
        Math.min(activeSeries.frames.length - 1, Math.max(0, mprIndices.axial))
      ] || activeSeries.frames[0]
    updateActiveTab({
      layout: '1x1',
      panes: [
        {
          seriesId: activeSeries.id,
          frameIndex: Math.min(
            activeSeries.frames.length - 1,
            Math.max(0, mprIndices.axial),
          ),
          viewport: defaultViewport(frame),
          measurements: [],
        },
      ],
      activePane: 0,
    })
  }

  useEffect(() => {
    if (!cine || tool !== 'cine' || !activeTab || !activeStudy) return
    const ms = Math.max(40, Math.round(1000 / Math.max(1, cineFps)))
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
    }, ms)
    return () => window.clearInterval(id)
  }, [cine, tool, activeTabId, activeStudy, cineFps])

  /** Persist multi-slice stacks onto the study so Mini-tool Imagem is not stuck on 1/1. */
  const hydrateStudyStacks = (study: Study, pool: Study[]): Study => {
    let changed = false
    const series = study.series.map((host) => {
      if (host.frames.length >= 2) return host
      const source =
        resolveMprSeries(study, host) || resolveMprAcrossStudies(pool, study, host)
      if (!source || source.frames.length <= host.frames.length) return host
      changed = true
      return { ...host, frames: source.frames }
    })
    return changed ? { ...study, series } : study
  }

  const ingestFiles = async (
    files: File[],
    source: Study['source'] = 'local',
    statusLabel?: string,
  ) => {
    if (!files.length) return
    setStatus(tr('statusImporting', { n: files.length }))
    const { studies: loadedRaw, errors } = await loadDicomFiles(files, source)
    if (!loadedRaw.length) {
      setStatus(errors[0] ? `${tr('statusNoDicom')} — ${errors[0]}` : tr('statusNoDicom'))
      return
    }
    const loaded = loadedRaw.map((st) => hydrateStudyStacks(st, loadedRaw))
    setStudies((prev) => [...loaded, ...prev])
    const first = loaded[0]
    setSelectedPatient(patientKey(first))
    setSelectedStudyId(first.id)
    const firstSeries =
      [...first.series].sort((a, b) => b.frames.length - a.frames.length)[0] || first.series[0]
    if (firstSeries) openSeries(first, firstSeries.id, 'new')
    const warn = errors.length ? ` (${errors.length} falha${errors.length > 1 ? 's' : ''})` : ''
    if (statusLabel) {
      setStatus(`${tr('orthancStatusOk', { label: statusLabel })}${warn}`)
      return
    }
    const mprReady = canOpenMpr(first, firstSeries, loaded)
    const sliceCount =
      resolveMprAcrossStudies(loaded, first, firstSeries)?.frames.length ||
      resolveMprSeries(first, firstSeries)?.frames.length ||
      firstSeries?.frames.length ||
      0
    const singleSliceHint =
      sliceCount <= 1 ? ` · ${tr('statusImportFolderHint')}` : ''
    setStatus(
      mprReady
        ? `${tr('statusImported', { n: loaded.length })}${warn} · ${tr('statusMprReady', { n: sliceCount })}`
        : `${tr('statusImported', { n: loaded.length })}${warn} · ${tr('statusMprNotReady')}${singleSliceHint}`,
    )
  }

  /** Deep-link from Orthanc Explorer: ?orthancStudy=&orthancSeries=&dicomweb= (or web+amspac) */
  useEffect(() => {
    if (orthancDeepLinkDone.current) return
    let params: URLSearchParams
    try {
      params = new URLSearchParams(window.location.search)
      // Protocol handler: ./index.html?ams=web+amspac://open/?orthancStudy=...
      const amsRaw = params.get('ams')
      if (amsRaw) {
        const q = amsRaw.includes('?') ? amsRaw.slice(amsRaw.indexOf('?') + 1) : amsRaw
        const fromProto = new URLSearchParams(q)
        fromProto.forEach((v, k) => {
          if (!params.has(k)) params.set(k, v)
        })
      }
    } catch {
      return
    }
    let studyUid = params.get('orthancStudy')?.trim() || ''
    const orthancId = params.get('orthancId')?.trim() || ''
    const orthancSeriesId = params.get('orthancSeriesId')?.trim() || ''
    if (!studyUid && !orthancId && !orthancSeriesId) return
    orthancDeepLinkDone.current = true
    let seriesUid = params.get('orthancSeries')?.trim() || ''
    const dicomweb = params.get('dicomweb')?.trim()
    if (dicomweb) {
      try {
        setDicomwebBase(dicomweb)
      } catch {
        /* ignore */
      }
    }

    let cancelled = false
    ;(async () => {
      setStatus(tr('orthancDeepLinkLoading'))
      try {
        if (!studyUid) {
          const resolved = await resolveOrthancLink({
            orthancId: orthancId || undefined,
            orthancSeriesId: orthancSeriesId || undefined,
          })
          studyUid = resolved.studyUid
          if (!seriesUid) seriesUid = resolved.seriesUid
        }
        let targetSeries = seriesUid
        if (!targetSeries) {
          const series = await listSeries(studyUid)
          targetSeries = series[0]?.seriesInstanceUid || ''
        }
        if (!targetSeries) {
          if (!cancelled) setStatus(tr('orthancDeepLinkEmpty'))
          return
        }
        const bufs = await fetchSeriesDicoms(studyUid, targetSeries)
        if (cancelled) return
        const files = bufs.map(
          (b) => new File([b.data], b.name, { type: 'application/dicom' }),
        )
        await ingestFiles(files, 'orthanc', `${studyUid.slice(-8)} · ${targetSeries.slice(-8)}`)
        // Clean query so refresh does not re-fetch
        try {
          const url = new URL(window.location.href)
          url.searchParams.delete('orthancStudy')
          url.searchParams.delete('orthancSeries')
          url.searchParams.delete('orthancId')
          url.searchParams.delete('orthancSeriesId')
          url.searchParams.delete('dicomweb')
          url.searchParams.delete('ams')
          url.searchParams.delete('amsApp')
          window.history.replaceState({}, '', url.toString())
        } catch {
          /* ignore */
        }
      } catch (e) {
        if (!cancelled) {
          setStatus(
            `${tr('orthancDeepLinkFail')}: ${e instanceof Error ? e.message : String(e)}`,
          )
        }
      }
    })()

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot deep link on mount
  }, [])

  const onImport = async (fileList: FileList | null) => {
    if (!fileList?.length) return
    setStatus(tr('statusImporting', { n: fileList.length }))
    // Expand a .zip of DICOMs if the user picked the sample archive
    const expanded: File[] = []
    for (const file of [...fileList]) {
      const isZip =
        file.name.toLowerCase().endsWith('.zip') ||
        file.type === 'application/zip' ||
        file.type === 'application/x-zip-compressed'
      if (!isZip) {
        expanded.push(file)
        continue
      }
      try {
        const { unzipSync } = await import('fflate')
        const zipped = new Uint8Array(await file.arrayBuffer())
        const entries = unzipSync(zipped)
        for (const [name, data] of Object.entries(entries)) {
          if (name.startsWith('__MACOSX') || name.endsWith('/')) continue
          const base = name.split('/').pop() || name
          if (base.startsWith('.')) continue
          const looksDicom =
            /\.(dcm|dicom|ima)$/i.test(base) || !base.includes('.')
          if (!looksDicom) continue
          expanded.push(new File([data], base, { type: 'application/dicom' }))
        }
      } catch (err) {
        console.warn('ZIP import failed', err)
        setStatus(tr('statusZipFail'))
        return
      }
    }
    if (!expanded.length) {
      setStatus(tr('statusNoDicom'))
      return
    }
    await ingestFiles(expanded, 'local')
  }

  const exportView = () => {
    const canvas = document.querySelector('.viewport.active canvas') as HTMLCanvasElement | null
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `ams-pacs-${Date.now()}.png`
    a.click()
  }

  const copyViewport = async () => {
    const canvas = document.querySelector('.viewport.active canvas') as HTMLCanvasElement | null
    if (!canvas) {
      setStatus(tr('shareNeedView'))
      return
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      )
      if (!blob) throw new Error('blob')
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ])
        setStatus(tr('copyViewportOk'))
        return
      }
      throw new Error('clipboard')
    } catch {
      try {
        exportView()
        setStatus(tr('copyViewportFail'))
      } catch {
        setStatus(tr('copyViewportFail'))
      }
    }
  }

  const activePane = activeTab?.panes[activeTab.activePane]
  const activeSeries = activeStudy?.series.find((s) => s.id === activePane?.seriesId)

  const undoLastMeasure = () => {
    if (!activeTab || !activePane?.measurements.length) return
    updatePane(activeTab.activePane, {
      measurements: activePane.measurements.slice(0, -1),
    })
  }

  const getShareContext = () => {
    const canvas = document.querySelector('.viewport.active canvas') as HTMLCanvasElement | null
    if (!canvas || !activeStudy || !activeSeries) return null
    const patientLabel = displayName(activeStudy.patientName)
    const text = buildShareText({
      lang,
      modality: activeSeries.modality,
      studyDesc: activeStudy.studyDescription,
      seriesDesc: activeSeries.seriesDescription,
      institution: activeStudy.institution,
      anonymize: shareAnon,
      patientLabel,
      patientId: activeStudy.patientId,
      studyDate: formatDicomDate(activeStudy.studyDate),
    })
    const caption = shareCaptionLines({
      anonymize: shareAnon,
      patientLabel,
      studyDesc: activeStudy.studyDescription,
      modality: activeSeries.modality,
      seriesDesc: activeSeries.seriesDescription,
    })
    const shareCanvas = composeShareCanvas(canvas, caption)
    return {
      canvas: shareCanvas,
      text,
      title: 'AMS PACS',
      fileName: `ams-pacs-${shareAnon ? 'anon' : 'view'}-${Date.now()}.png`,
    }
  }

  const openReport = () => {
    const ctx = getShareContext()
    if (!ctx) {
      setStatus(tr('shareNeedView'))
      setTbMenu(null)
      return
    }
    setReportImage(ctx.canvas.toDataURL('image/png'))
    setReportOpen(true)
    setTbMenu(null)
  }

  const mouseTools: { id: Tool; label: string; key: string }[] = [
    { id: 'wl', label: tr('toolWl'), key: 'W' },
    { id: 'pan', label: tr('toolPan'), key: 'T' },
    { id: 'zoom', label: tr('toolZoom'), key: 'Z' },
    { id: 'scroll', label: tr('toolScroll'), key: 'S' },
    { id: 'rotate', label: tr('toolRotate'), key: 'R' },
    { id: 'length', label: tr('toolLength'), key: 'M' },
    { id: 'angle', label: tr('toolAngle'), key: 'A' },
    { id: 'cobb', label: tr('toolCobb'), key: 'O' },
    { id: 'polyline', label: tr('toolPolyline'), key: 'Y' },
    { id: 'polygon', label: tr('toolPolygon'), key: 'N' },
    { id: 'ellipse', label: tr('toolEllipse'), key: 'E' },
    { id: 'rectangle', label: tr('toolRectangle'), key: 'B' },
    { id: 'ctr', label: tr('toolCtr'), key: 'H' },
    { id: 'height', label: tr('toolHeight'), key: 'D' },
    { id: 'hline', label: tr('toolHline'), key: 'U' },
    { id: 'arrow', label: tr('toolArrow'), key: 'V' },
    { id: 'pencil', label: tr('toolPencil'), key: 'F' },
    { id: 'calibrate', label: tr('toolCalibrate'), key: 'K' },
    { id: 'mask', label: tr('toolMask'), key: 'J' },
    { id: 'probe', label: tr('toolProbe'), key: 'P' },
    { id: 'intensity', label: tr('toolIntensity'), key: 'I' },
    { id: 'annotate', label: tr('toolAnnotate'), key: 'G' },
    { id: 'magnifier', label: tr('toolMagnifier'), key: 'L' },
    { id: 'crosshair', label: tr('toolCrosshair'), key: 'X' },
    { id: 'cine', label: tr('toolCine'), key: 'C' },
  ]

  const primaryToolOrder: Tool[] = ['wl', 'zoom', 'pan', 'length', 'scroll']
  const primaryTools = primaryToolOrder
    .map((id) => mouseTools.find((t) => t.id === id))
    .filter((t): t is (typeof mouseTools)[number] => Boolean(t))
  const measureTools = mouseTools.filter((t) =>
    [
      'angle',
      'cobb',
      'polyline',
      'polygon',
      'ellipse',
      'rectangle',
      'ctr',
      'height',
      'hline',
      'arrow',
      'pencil',
      'calibrate',
      'mask',
      'probe',
      'intensity',
      'annotate',
    ].includes(t.id),
  )
  const moreTools = mouseTools.filter((t) =>
    ['rotate', 'magnifier', 'crosshair', 'cine'].includes(t.id),
  )
  const mprExtractOpts = useMemo(
    () => ({
      projection: mprProjection,
      slabHalf: mprProjection === 'thin' ? 0 : mprSlabHalf,
    }),
    [mprProjection, mprSlabHalf],
  )

  /** Avoid recomputing MIP/MinIP/AVG slabs on every unrelated React render. */
  const mprPaneKey = useMemo(() => {
    if (!activeTab || !mprVolume) return ''
    return activeTab.panes
      .map((p) => `${p.mprPlane || ''}:${p.frameIndex}:${p.seriesId}`)
      .join('|')
  }, [activeTab, mprVolume])

  const mprFramesByPane = useMemo(() => {
    if (!activeTab || !mprVolume || !mprPaneKey) return null as (ReturnType<typeof extractPlane> | null)[] | null
    return activeTab.panes.map((pane) => {
      if (!pane.mprPlane) return null
      const series = activeStudy?.series.find((s) => s.id === pane.seriesId)
      if (!series || mprVolume.sourceSeriesId !== series.id) return null
      return extractPlane(mprVolume, pane.mprPlane, pane.frameIndex, mprExtractOpts)
    })
    // Only recompute when plane indices / projection / volume change — not on W/L pan/zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mprVolume, mprPaneKey, mprExtractOpts, activeStudy?.id])

  const primaryLayouts = LAYOUTS.filter((l) => ['1x1', '1x2', '2x2'].includes(l.id))
  const extraLayouts = LAYOUTS.filter((l) => ['1x3', '2x3'].includes(l.id))

  const toggleTb = (id: string) => setTbMenu((cur) => (cur === id ? null : id))

  const pickTool = (id: Tool) => {
    setTool(id)
    setCine(id === 'cine')
    setTbMenu(null)
  }

  const hist = useMemo(() => {
    if (!activeSeries || !activePane) return null
    const frame =
      activePane.mprPlane && mprFramesByPane
        ? mprFramesByPane[activeTab?.activePane ?? 0]
        : activeSeries.frames[activePane.frameIndex] || activeSeries.frames[0]
    return frame ? buildHistogram(frame) : null
  }, [activeSeries, activePane, activeTab?.activePane, mprFramesByPane])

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
        o: 'cobb',
        y: 'polyline',
        n: 'polygon',
        e: 'ellipse',
        b: 'rectangle',
        h: 'ctr',
        d: 'height',
        u: 'hline',
        v: 'arrow',
        f: 'pencil',
        k: 'calibrate',
        j: 'mask',
        p: 'probe',
        i: 'intensity',
        g: 'annotate',
        l: 'magnifier',
        x: 'crosshair',
        c: 'cine',
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !e.shiftKey) {
        // Prefer copy viewport over tool 'c' when Ctrl/Cmd held
        e.preventDefault()
        void copyViewport()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undoLastMeasure()
        return
      }
      const nextTool = map[e.key.toLowerCase()]
      if (nextTool) {
        setTool(nextTool)
        setCine(nextTool === 'cine')
      }
      if (e.key === 'Escape') {
        setTbMenu(null)
        setMenuOpen(null)
        setAiOpen(false)
        // MedDream-like: Escape cancels the active tool draft / returns to W/L,
        // without wiping finished measurements.
        if (tool !== 'wl') {
          setTool('wl')
          setCine(false)
        }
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
      style={phoneUi ? undefined : ({ zoom: uiZoom } as CSSProperties)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        onImport(e.dataTransfer.files)
      }}
      onClick={() => {
        setMenuOpen(null)
        setTbMenu(null)
        setMobileNav(false)
        setAiOpen(false)
      }}
    >
      <header className="menu-bar">
        <div className="app-title">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}ams-pacs-logo-header.png?v=10`} alt="AMS PACS" />
        </div>
        <button
          type="button"
          className={`nav-burger ${mobileNav ? 'on' : ''}`}
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation()
            setMobileNav((v) => !v)
            setMenuOpen(null)
            setTbMenu(null)
          }}
        >
          ☰
        </button>
        <nav className={`menus ${mobileNav ? 'open' : ''}`} onClick={(e) => e.stopPropagation()}>
          {[
            {
              id: 'file',
              label: tr('menuFile'),
              items: [
                { label: tr('importDicom'), action: () => fileRef.current?.click() },
                { label: tr('importFolder'), action: () => folderRef.current?.click() },
                { label: tr('openStudies'), action: () => setOrthancOpen(true) },
                { label: tr('exportPng'), action: exportView },
                { label: tr('copyViewport'), action: () => void copyViewport() },
                { label: tr('reportCreate'), action: openReport },
              ],
            },
            {
              id: 'view',
              label: tr('menuView'),
              items: [
                {
                  label: showAnnotations ? tr('hideAnnotations') : tr('showAnnotations'),
                  action: () => setShowAnnotations((v) => !v),
                },
                {
                  label: showMeasures ? tr('hideMeasures') : tr('showMeasures'),
                  action: () => setShowMeasures((v) => !v),
                },
                {
                  label: showRulers ? tr('hideRulers') : tr('showRulers'),
                  action: () => setShowRulers((v) => !v),
                },
                {
                  label: showRefLines ? tr('hideRefLines') : tr('showRefLines'),
                  action: () => setShowRefLines((v) => !v),
                },
                {
                  label: sync ? tr('syncOff') : tr('syncOn'),
                  action: () => setSync((v) => !v),
                },
                {
                  label: tr('explorerToggle'),
                  action: () => setExplorerOpen((v) => !v),
                },
                {
                  label: tr('infoPanel'),
                  action: () => setInfoOpen((v) => !v),
                },
                {
                  label: tr('fullscreen'),
                  action: () => {
                    if (!document.fullscreenElement) {
                      document.documentElement.requestFullscreen?.()
                    } else {
                      document.exitFullscreen?.()
                    }
                  },
                },
                { label: tr('uiZoomIn'), action: () => bumpUiZoom(1) },
                { label: tr('uiZoomOut'), action: () => bumpUiZoom(-1) },
                { label: tr('uiZoomReset'), action: () => applyUiZoom(DEFAULT_UI_ZOOM) },
                { label: tr('layout', { id: '1×1' }), action: () => changeLayout('1x1') },
                { label: tr('layout', { id: '1×2' }), action: () => changeLayout('1x2') },
                { label: tr('layout', { id: '1×3' }), action: () => changeLayout('1x3') },
                { label: tr('layout', { id: '2×2' }), action: () => changeLayout('2x2') },
                { label: tr('layout', { id: '2×3' }), action: () => changeLayout('2x3') },
              ],
            },
            {
              id: 'tools',
              label: tr('menuTools'),
              items: mouseTools.map((toolItem) => ({
                label: `${toolItem.label} (${toolItem.key})`,
                action: () => {
                  setTool(toolItem.id)
                  setCine(toolItem.id === 'cine')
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
                        setMobileNav(false)
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="mobile-nav-extras">
            <div className="ui-zoom" onClick={(e) => e.stopPropagation()} title={tr('uiZoom')}>
              <button type="button" onClick={() => bumpUiZoom(-1)} title={tr('uiZoomOut')}>
                A−
              </button>
              <button
                type="button"
                className="ui-zoom-value"
                onClick={() => applyUiZoom(DEFAULT_UI_ZOOM)}
                title={tr('uiZoomReset')}
              >
                {Math.round(uiZoom * 100)}%
              </button>
              <button type="button" onClick={() => bumpUiZoom(1)} title={tr('uiZoomIn')}>
                A+
              </button>
            </div>
          </div>
        </nav>
        <div className="header-center">
          <div className={`ai-launch-wrap ${aiOpen ? 'on' : ''}`}>
            <button
              type="button"
              className={`ai-launch ai-launch-center ${aiOpen ? 'on' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                setAiOpen((v) => !v)
              }}
              title={tr('aiTitle')}
            >
              <span className="ai-launch-glow" aria-hidden />
              <span className="ai-launch-ring" aria-hidden />
              <span className="ai-launch-mark" aria-hidden>
                ✦
              </span>
              <span className="ai-launch-text">{tr('ai')}</span>
            </button>
          </div>
        </div>
        <div className="header-right">
          <div className="lang-switch header-lang-right" onClick={(e) => e.stopPropagation()}>
            {LANGS.map((l) => (
              <button
                key={l.id}
                className={lang === l.id ? 'on' : ''}
                title={l.label}
                onClick={() => setLanguage(l.id)}
              >
                {l.native}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="profile-chip"
            title={tr('profile')}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="profile-avatar" aria-hidden>
              A
            </span>
            <span>{tr('profile')}</span>
          </button>
          <div className="status-line">{status}</div>
        </div>
      </header>

      <div className="toolbar-row meddream-tb">
        <div className="tb-group">
          <div className="tb-flyout">
            <IconBtn
              icon="import"
              label={tr('import')}
              title={tr('import')}
              caret
              active={tbMenu === 'import'}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('import')
              }}
            />
            {tbMenu === 'import' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setTbMenu(null)
                    fileRef.current?.click()
                  }}
                >
                  {tr('importDicom')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTbMenu(null)
                    folderRef.current?.click()
                  }}
                >
                  {tr('importFolder')}
                </button>
              </div>
            )}
          </div>
          <IconBtn
            icon="orthanc"
            label={tr('openStudies')}
            title={tr('orthancOpen')}
            onClick={() => setOrthancOpen(true)}
          />
          <IconBtn
            icon="demo3d"
            label={tr('openDemo3d')}
            title={tr('openDemo3dTitle')}
            className="tb-demo-3d"
            onClick={openDemo3d}
          />
          <IconBtn
            icon="export"
            label={tr('export')}
            title={tr('exportPng')}
            className="tb-phone-hide"
            disabled={!activeTab}
            onClick={exportView}
          />
          <IconBtn
            icon="copy"
            label={tr('copyViewport')}
            title={tr('copyViewport')}
            disabled={!activeTab}
            className="tb-phone-hide"
            onClick={() => void copyViewport()}
          />
          <label className="tb-anon-toggle" title={tr('shareAnon')}>
            <input
              type="checkbox"
              checked={shareAnon}
              onChange={(e) => setShareAnon(e.target.checked)}
            />
            <span>{tr('shareAnonShort')}</span>
          </label>
          <IconBtn
            icon="report"
            label={tr('reportCreate')}
            disabled={!activeTab}
            onClick={openReport}
          />
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".dcm,.dicom,.zip,application/dicom,application/zip,*/*"
            hidden
            onChange={(e) => onImport(e.target.files)}
          />
          <input
            ref={(el) => {
              folderRef.current = el
              if (el) {
                el.setAttribute('webkitdirectory', '')
                el.setAttribute('directory', '')
              }
            }}
            type="file"
            multiple
            hidden
            onChange={(e) => onImport(e.target.files)}
          />
        </div>

        <div className="tb-group" title={tr('menuTools')}>
          {primaryTools.map((t) => (
            <IconBtn
              key={t.id}
              icon={t.id}
              label={t.label}
              title={`${t.label} [${t.key}]`}
              active={tool === t.id}
              className={t.id === 'scroll' ? 'tb-phone-hide' : ''}
              onClick={() => pickTool(t.id)}
            />
          ))}

          <div className="tb-flyout">
            <IconBtn
              icon="measure"
              label={tr('tbMeasure')}
              caret
              active={tbMenu === 'measure' || measureTools.some((t) => t.id === tool)}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('measure')
              }}
            />
            {tbMenu === 'measure' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                {measureTools.map((t) => (
                  <button
                    key={t.id}
                    className={tool === t.id ? 'on' : ''}
                    onClick={() => pickTool(t.id)}
                  >
                    {t.label} <kbd>{t.key}</kbd>
                  </button>
                ))}
                <button
                  disabled={!activePane?.measurements.length}
                  onClick={() => {
                    undoLastMeasure()
                    setTbMenu(null)
                  }}
                >
                  {tr('undoMeasure')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, { measurements: [] })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('clearMeasures')}
                </button>
                <button
                  onClick={() => {
                    setShowMeasures((v) => !v)
                    setTbMenu(null)
                  }}
                >
                  {showMeasures ? tr('hideMeasures') : tr('showMeasures')}
                </button>
                <button
                  onClick={() => {
                    setShowRulers((v) => !v)
                    setTbMenu(null)
                  }}
                >
                  {showRulers ? tr('hideRulers') : tr('showRulers')}
                </button>
              </div>
            )}
          </div>

          <div className="tb-flyout">
            <IconBtn
              icon="more"
              label={tr('tbMore')}
              caret
              active={tbMenu === 'more' || moreTools.some((t) => t.id === tool)}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('more')
              }}
            />
            {tbMenu === 'more' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                {moreTools.map((t) => (
                  <button
                    key={t.id}
                    className={tool === t.id ? 'on' : ''}
                    onClick={() => pickTool(t.id)}
                  >
                    {t.label} <kbd>{t.key}</kbd>
                  </button>
                ))}
                <label className="cine-fps tb-cine" title={tr('cineFps')}>
                  {tr('cineFps')}
                  <input
                    type="range"
                    min={2}
                    max={24}
                    value={cineFps}
                    onChange={(e) => setCineFps(Number(e.target.value))}
                  />
                  <span>{cineFps}</span>
                </label>
              </div>
            )}
          </div>

          <IconBtn
            icon="mpr"
            label={tr('toolMpr')}
            active={Boolean(mprVolume)}
            title={
              activeStudy && canOpenMpr(activeStudy, activeSeries, studies)
                ? tr('toolMpr')
                : tr('toolMprNeedStack')
            }
            onClick={openMpr}
          />
        </div>

        <div className="tb-group">
          <div className="tb-flyout">
            <IconBtn
              icon="layout"
              label={tr('tbLayout')}
              caret
              active={tbMenu === 'layout'}
              disabled={!activeTab}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('layout')
              }}
            />
            {tbMenu === 'layout' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                {[...primaryLayouts, ...extraLayouts].map((l) => (
                  <button
                    key={l.id}
                    className={activeTab?.layout === l.id ? 'on' : ''}
                    onClick={() => {
                      changeLayout(l.id)
                      setTbMenu(null)
                    }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="tb-group">
          <IconBtn
            icon="sync"
            label={tr('sync')}
            className="tb-phone-hide"
            active={sync}
            title={tr('sync')}
            onClick={() => setSync((v) => !v)}
          />
          <IconBtn
            icon="reset"
            label={tr('reset')}
            className="tb-phone-hide"
            disabled={!activeTab || !activePane || !activeSeries}
            onClick={() => {
              if (!activeTab || !activePane || !activeSeries) return
              updatePane(activeTab.activePane, {
                viewport: defaultViewport(activeSeries.frames[activePane.frameIndex]),
                measurements: [],
              })
            }}
          />

          <div className="tb-flyout end" data-tb="transform">
            <IconBtn
              icon="transform"
              label={tr('tbTransform')}
              caret
              active={tbMenu === 'transform'}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('transform')
              }}
            />
            {tbMenu === 'transform' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: { ...activePane.viewport, scale: 1, translation: { x: 0, y: 0 } },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('fit')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          scale: 2.2,
                          translation: { x: 0, y: 0 },
                        },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('actualSize')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          invert: !activePane.viewport.invert,
                        },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('invert')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          rotation: (activePane.viewport.rotation + 90) % 360,
                        },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('rotate90')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          hflip: !activePane.viewport.hflip,
                        },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('flipH')}
                </button>
                <button
                  disabled={!activePane}
                  onClick={() => {
                    if (activeTab && activePane) {
                      updatePane(activeTab.activePane, {
                        viewport: {
                          ...activePane.viewport,
                          vflip: !activePane.viewport.vflip,
                        },
                      })
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('flipV')}
                </button>
                <div className="tb-dropdown-sep" aria-hidden />
                {Object.entries(WL_PRESETS).map(([name, wl]) => (
                  <button
                    key={name}
                    disabled={!activePane}
                    onClick={() => {
                      if (activeTab && activePane) {
                        updatePane(activeTab.activePane, {
                          viewport: { ...activePane.viewport, wl: { ...wl } },
                        })
                      }
                      setTbMenu(null)
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="tb-flyout end tb-phone-hide">
            <IconBtn
              icon="presets"
              label={tr('tbPresets')}
              caret
              active={tbMenu === 'presets'}
              disabled={!activePane}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('presets')
              }}
            />
            {tbMenu === 'presets' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                {Object.entries(WL_PRESETS).map(([name, wl]) => (
                  <button
                    key={name}
                    onClick={() => {
                      if (activeTab && activePane) {
                        updatePane(activeTab.activePane, {
                          viewport: { ...activePane.viewport, wl: { ...wl } },
                        })
                      }
                      setTbMenu(null)
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            className="ui-zoom tb-ui-zoom"
            onClick={(e) => e.stopPropagation()}
            title={tr('uiZoom')}
          >
            <button type="button" onClick={() => bumpUiZoom(-1)} title={`${tr('uiZoomOut')} (Ctrl+-)`}>
              A−
            </button>
            <button
              type="button"
              className="ui-zoom-value"
              onClick={() => applyUiZoom(DEFAULT_UI_ZOOM)}
              title={tr('uiZoomReset')}
            >
              {Math.round(uiZoom * 100)}%
            </button>
            <button type="button" onClick={() => bumpUiZoom(1)} title={`${tr('uiZoomIn')} (Ctrl+=)`}>
              A+
            </button>
          </div>

          <div className="tb-flyout end tb-phone-span2">
            <IconBtn
              icon="panels"
              label={tr('tbView')}
              caret
              active={tbMenu === 'panels' || explorerOpen || sideOpen || infoOpen}
              onClick={(e) => {
                e.stopPropagation()
                toggleTb('panels')
              }}
            />
            {tbMenu === 'panels' && (
              <div className="tb-dropdown" onClick={(e) => e.stopPropagation()}>
                <button
                  className={explorerOpen ? 'on' : ''}
                  onClick={() => {
                    setExplorerOpen((v) => !v)
                    setTbMenu(null)
                  }}
                >
                  {tr('explorerToggle')}
                </button>
                <button
                  className={sideOpen ? 'on' : ''}
                  onClick={() => {
                    setSideOpen((v) => !v)
                    setTbMenu(null)
                  }}
                >
                  {tr('sideToggle')}
                </button>
                <button
                  className={infoOpen ? 'on' : ''}
                  onClick={() => {
                    setInfoOpen((v) => !v)
                    if (!sideOpen) setSideOpen(true)
                    setTbMenu(null)
                  }}
                >
                  {tr('infoPanel')}
                </button>
                <button
                  className={sync ? 'on' : ''}
                  onClick={() => {
                    setSync((v) => !v)
                    setTbMenu(null)
                  }}
                >
                  {tr('sync')}
                </button>
                <button
                  disabled={!activeTab || !activePane || !activeSeries}
                  onClick={() => {
                    if (!activeTab || !activePane || !activeSeries) return
                    updatePane(activeTab.activePane, {
                      viewport: defaultViewport(activeSeries.frames[activePane.frameIndex]),
                      measurements: [],
                    })
                    setTbMenu(null)
                  }}
                >
                  {tr('reset')}
                </button>
                <button
                  disabled={!activeTab}
                  onClick={() => {
                    exportView()
                    setTbMenu(null)
                  }}
                >
                  {tr('export')}
                </button>
                <button
                  onClick={() => {
                    if (!document.fullscreenElement) {
                      document.documentElement.requestFullscreen?.()
                    } else {
                      document.exitFullscreen?.()
                    }
                    setTbMenu(null)
                  }}
                >
                  {tr('fullscreen')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className={`workspace ${!activeTab || !activeStudy ? 'workspace-empty' : ''} ${
          explorerOpen && activeTab && activeStudy ? 'has-explorer' : 'no-explorer'
        }`}
      >
        {!explorerOpen && activeTab && activeStudy && (
          <button
            type="button"
            className="panel-reopen panel-reopen-left"
            title={tr('explorerToggle')}
            onClick={() => setExplorerOpen(true)}
          >
            <span aria-hidden>⟩</span>
            <span className="panel-reopen-label">{tr('explorerToggle')}</span>
          </button>
        )}
        {explorerOpen && activeTab && activeStudy && (
        <aside className="dicom-explorer">
          <div className="explorer-head">
            <span>{tr('explorer')}</span>
            <button
              type="button"
              className="panel-collapse"
              title={tr('explorerToggle')}
              onClick={() => setExplorerOpen(false)}
            >
              ⟨
            </button>
          </div>
          <label className="patient-select">
            <span>{tr('patient')}</span>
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
                        title={tr('seriesTitle')}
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
                          const choice = window.prompt(tr('openSeriesPrompt'), '1')
                          if (choice === '2') openSeries(study, series.id, 'new')
                          else if (choice === '3') openSeries(study, series.id, 'add')
                          else openSeries(study, series.id, 'replace')
                        }}
                      >
                        <SeriesThumb frame={mid} wl={defaultViewport(mid).wl} />
                        <div className="thumb-meta">
                          <strong>
                            {series.modality} {series.seriesNumber}/{series.frames.length}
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

          <div className="explorer-foot">{tr('dragSeries')}</div>
        </aside>
        )}

        <section className="main-area">
          <div className="tab-bar">
            {tabs.length === 0 && <div className="tab empty">{tr('noViewer')}</div>}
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
              <img className="empty-logo" src={`${import.meta.env.BASE_URL}ams-pacs-logo-header.png?v=10`} alt="AMS PACS" />
              <h2>{tr('emptyTitle')}</h2>
              <p className="tagline">{tr('emptyTagline')}</p>
              <p>{tr('emptyBody')}</p>
              <div className="empty-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    const s = currentStudies[0] || studies[0]
                    if (s) openSeries(s, s.series[0].id, 'new')
                  }}
                >
                  {tr('openDemo')}
                </button>
              </div>
              <ul className="hints">
                <li>{tr('hintLeft')}</li>
                <li>{tr('hintMiddle')}</li>
                <li>{tr('hintWheel')}</li>
                <li>{tr('hintRight')}</li>
              </ul>
            </div>
          ) : (
            <div className={`viewer-body ${sideOpen ? 'has-side' : 'no-side'}`}>
              <div className="viewer-main">
              {mprVolume && (
                <div className="mpr-plane-bar" role="tablist" aria-label="MPR">
                  {(activeTab.layout === '1x1' || phoneUi) &&
                    (
                      [
                        ['axial', tr('planeAxial')],
                        ['sagittal', tr('planeSagittal')],
                        ['coronal', tr('planeCoronal')],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={mprPlane === id}
                        className={mprPlane === id ? 'on' : ''}
                        onClick={() => switchMprPlane(id)}
                      >
                        {label}
                      </button>
                    ))}
                  <span className="mpr-proj-label" title={tr('mprProjection')}>
                    {tr('mprProjection')}
                  </span>
                  {(
                    [
                      ['thin', tr('mprThin')],
                      ['mip', tr('mprMip')],
                      ['minip', tr('mprMinip')],
                      ['avg', tr('mprAvg')],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={mprProjection === id ? 'on' : ''}
                      onClick={() => startTransition(() => setMprProjection(id))}
                    >
                      {label}
                    </button>
                  ))}
                  {mprProjection !== 'thin' && (
                    <label className="mpr-slab" title={tr('mprSlab')}>
                      {tr('mprSlab')}
                      <input
                        type="range"
                        min={1}
                        max={12}
                        value={mprSlabHalf}
                        onChange={(e) => {
                          const v = Number(e.target.value)
                          startTransition(() => setMprSlabHalf(v))
                        }}
                      />
                      <span>{mprSlabHalf * 2 + 1}</span>
                    </label>
                  )}
                  <button type="button" className="mpr-exit" onClick={exitMpr}>
                    {tr('mprExit')}
                  </button>
                </div>
              )}
              <div
                className={`viewport-grid ${mprVolume ? 'mpr-mode' : ''} ${
                  mprVolume && activeTab.layout === '2x2' ? 'mpr-quad' : ''
                }`}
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
                  if (!series) return <div key={index} className="viewport empty" />
                  const planeLabel =
                    pane.mprPlane === 'axial'
                      ? tr('planeAxial')
                      : pane.mprPlane === 'sagittal'
                        ? tr('planeSagittal')
                        : pane.mprPlane === 'coronal'
                          ? tr('planeCoronal')
                          : null
                  const mprReady =
                    pane.mprPlane &&
                    mprVolume &&
                    mprVolume.sourceSeriesId === series.id
                  const rawFrame = mprReady
                    ? mprFramesByPane?.[index] ?? null
                    : series.frames[pane.frameIndex]
                  if (!rawFrame) return <div key={index} className="viewport empty" />
                  const frame = pane.spacingOverride
                    ? { ...rawFrame, pixelSpacing: pane.spacingOverride }
                    : rawFrame
                  const totalFrames = mprReady
                    ? planeCount(mprVolume, pane.mprPlane!)
                    : series.frames.length
                  const refLines =
                    showRefLines && mprReady && mprVolume
                      ? pane.mprPlane === 'axial'
                        ? {
                            v: mprIndices.sagittal / Math.max(1, mprVolume.cols - 1),
                            h: mprIndices.coronal / Math.max(1, mprVolume.rows - 1),
                          }
                        : pane.mprPlane === 'sagittal'
                          ? {
                              v: mprIndices.axial / Math.max(1, mprVolume.depth - 1),
                              h: mprIndices.coronal / Math.max(1, mprVolume.rows - 1),
                            }
                          : {
                              v: mprIndices.sagittal / Math.max(1, mprVolume.cols - 1),
                              h: 1 - mprIndices.axial / Math.max(1, mprVolume.depth - 1),
                            }
                      : null
                  return (
                    <Viewport
                      key={`${pane.seriesId}-${pane.mprPlane || 'std'}-${index}`}
                      frame={frame}
                      viewport={pane.viewport}
                      tool={tool === 'scroll' ? 'wl' : tool}
                      active={activeTab.activePane === index}
                      measurements={pane.measurements}
                      showAnnotations={showAnnotations}
                      showMeasures={showMeasures}
                      showRulers={showRulers}
                      crosshair={crosshair}
                      onCrosshair={setCrosshair}
                      refLines={refLines}
                      onCalibrate={(spacing) => updatePane(index, { spacingOverride: spacing })}
                      overlay={{
                        patientName: displayName(activeStudy.patientName),
                        patientId: activeStudy.patientId,
                        sex: activeStudy.patientSex,
                        age: activeStudy.patientAge,
                        studyDesc: activeStudy.studyDescription,
                        seriesDesc: planeLabel
                          ? `MPR ${planeLabel}`
                          : series.seriesDescription,
                        modality: series.modality,
                        date: `${formatDicomDate(activeStudy.studyDate)} ${formatDicomTime(activeStudy.studyTime)}`,
                        institution: activeStudy.institution,
                        index: pane.frameIndex + 1,
                        total: totalFrames,
                      }}
                      onActivate={() => updateActiveTab({ activePane: index })}
                      onViewportChange={(viewport) => updatePane(index, { viewport })}
                      onMeasurementsChange={(measurements) => updatePane(index, { measurements })}
                      onScrollFrame={(delta) => {
                        const next = Math.min(
                          totalFrames - 1,
                          Math.max(0, pane.frameIndex + delta),
                        )
                        if (pane.mprPlane && mprVolume && activeTab) {
                          const plane = pane.mprPlane
                          setMprIndices((prev) => ({ ...prev, [plane]: next }))
                          setMprPlane(plane)
                          // Keep every pane of the same plane in sync (2×2 has two axials)
                          setTabs((prev) =>
                            prev.map((t) => {
                              if (t.id !== activeTab.id) return t
                              return {
                                ...t,
                                panes: t.panes.map((p) =>
                                  p.mprPlane === plane ? { ...p, frameIndex: next } : p,
                                ),
                              }
                            }),
                          )
                          return
                        }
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
                      labels={{
                        annotatePrompt: tr('annotatePrompt'),
                        calibratePrompt: tr('calibratePrompt'),
                        items: [
                          { id: 'wl', label: tr('ctxWl') },
                          { id: 'pan', label: tr('ctxPan') },
                          { id: 'zoom', label: tr('ctxZoom') },
                          { id: 'length', label: tr('ctxLength') },
                          { id: 'angle', label: tr('ctxAngle') },
                          { id: 'cobb', label: tr('toolCobb') },
                          { id: 'polyline', label: tr('toolPolyline') },
                          { id: 'polygon', label: tr('toolPolygon') },
                          { id: 'ctr', label: tr('toolCtr') },
                          { id: 'arrow', label: tr('toolArrow') },
                          { id: 'intensity', label: tr('toolIntensity') },
                          { id: 'ellipse', label: tr('toolEllipse') },
                          { id: 'rectangle', label: tr('toolRectangle') },
                          { id: 'probe', label: tr('ctxProbe') },
                          { id: 'magnifier', label: tr('toolMagnifier') },
                          { id: 'crosshair', label: tr('toolCrosshair') },
                          { id: 'reset', label: tr('ctxReset') },
                          { id: 'invert', label: tr('ctxInvert') },
                        ],
                      }}
                    />
                  )
                })}
              </div>
              </div>

              {!sideOpen && (
                <button
                  type="button"
                  className="panel-reopen panel-reopen-right"
                  title={tr('sideToggle')}
                  onClick={() => setSideOpen(true)}
                >
                  <span className="panel-reopen-label">{tr('miniTool')}</span>
                  <span aria-hidden>⟨</span>
                </button>
              )}
              {sideOpen && (
              <aside className="mini-tool side-rail">
                <div className="mini-head">
                  <span>{tr('miniTool')}</span>
                  <button
                    type="button"
                    className="panel-collapse"
                    title={tr('sideToggle')}
                    onClick={() => setSideOpen(false)}
                  >
                    ⟩
                  </button>
                </div>
                <label>
                  {tr('series')}
                  <select
                    value={activePane?.seriesId || ''}
                    onChange={(e) => {
                      const seriesId = e.target.value
                      let series = activeStudy.series.find((s) => s.id === seriesId)
                      if (!series || !activeTab) return
                      if (series.frames.length < 2) {
                        const hydrated = hydrateStudyStacks(activeStudy, studies)
                        const richer = hydrated.series.find((s) => s.id === seriesId)
                        if (richer && richer.frames.length > series.frames.length) {
                          setStudies((prev) =>
                            prev.map((st) => (st.id === activeStudy.id ? hydrated : st)),
                          )
                          series = richer
                        }
                      }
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
                <div className="mini-control">
                  <span className="mini-control-label">{tr('image')}</span>
                  <div className="mini-control-row">
                    <button
                      type="button"
                      className="mini-step"
                      title={tr('imagePrev')}
                      disabled={!activeTab || !activePane || (activePane.frameIndex || 0) <= 0}
                      onClick={() => setActiveImageIndex((activePane?.frameIndex || 0) - 1)}
                    >
                      ‹
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(
                        0,
                        (activePane?.mprPlane && mprVolume
                          ? planeCount(mprVolume, activePane.mprPlane)
                          : activeSeries?.frames.length || 1) - 1,
                      )}
                      value={activePane?.frameIndex || 0}
                      onChange={(e) => setActiveImageIndex(Number(e.target.value))}
                    />
                    <button
                      type="button"
                      className="mini-step"
                      title={tr('imageNext')}
                      disabled={
                        !activeTab ||
                        !activePane ||
                        (activePane.frameIndex || 0) >=
                          Math.max(
                            0,
                            (activePane.mprPlane && mprVolume
                              ? planeCount(mprVolume, activePane.mprPlane)
                              : activeSeries?.frames.length || 1) - 1,
                          )
                      }
                      onClick={() => setActiveImageIndex((activePane?.frameIndex || 0) + 1)}
                    >
                      ›
                    </button>
                  </div>
                  <span className="mini-control-value">
                    {(activePane?.frameIndex || 0) + 1}/
                    {activePane?.mprPlane && mprVolume
                      ? planeCount(mprVolume, activePane.mprPlane)
                      : activeSeries?.frames.length || 0}
                  </span>
                  <em className="mini-control-hint">{tr('imageHint')}</em>
                </div>
                <div className="mini-control">
                  <span className="mini-control-label">{tr('zoom')}</span>
                  <div className="mini-control-row">
                    <button
                      type="button"
                      className="mini-step"
                      title={tr('zoomOutView')}
                      disabled={!activeTab || !activePane}
                      onClick={() => {
                        if (!activeTab || !activePane) return
                        const next = Math.max(0.2, Math.round(activePane.viewport.scale * 100 - 10) / 100)
                        updatePane(activeTab.activePane, {
                          viewport: { ...activePane.viewport, scale: next },
                        })
                      }}
                    >
                      −
                    </button>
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
                    <button
                      type="button"
                      className="mini-step"
                      title={tr('zoomInView')}
                      disabled={!activeTab || !activePane}
                      onClick={() => {
                        if (!activeTab || !activePane) return
                        const next = Math.min(8, Math.round(activePane.viewport.scale * 100 + 10) / 100)
                        updatePane(activeTab.activePane, {
                          viewport: { ...activePane.viewport, scale: next },
                        })
                      }}
                    >
                      +
                    </button>
                  </div>
                  <span className="mini-control-value">
                    {Math.round((activePane?.viewport.scale || 1) * 100)}%
                  </span>
                  <em className="mini-control-hint">{tr('zoomHint')}</em>
                </div>
                <div className="mini-control mini-control-tools">
                  <span className="mini-control-label">{tr('tool')}</span>
                  <div className="mini-tool-btns">
                    <button
                      type="button"
                      className={tool === 'zoom' ? 'on' : ''}
                      onClick={() => setTool('zoom')}
                    >
                      {tr('ctxZoom')}
                    </button>
                    <button
                      type="button"
                      className={tool === 'pan' ? 'on' : ''}
                      onClick={() => setTool('pan')}
                    >
                      {tr('ctxPan')}
                    </button>
                  </div>
                  <em className="mini-control-hint">{tr('panHint')}</em>
                </div>
                <div className="meta-block">
                  <div>
                    <span>{tr('patient')}</span>
                    <strong>{displayName(activeStudy.patientName)}</strong>
                  </div>
                  <div>
                    <span>{tr('study')}</span>
                    <strong>{activeStudy.studyDescription}</strong>
                  </div>
                  <div>
                    <span>{tr('modality')}</span>
                    <strong>{activeStudy.modality}</strong>
                  </div>
                  <div>
                    <span>{tr('tool')}</span>
                    <strong>{mouseTools.find((toolItem) => toolItem.id === tool)?.label}</strong>
                  </div>
                </div>
                {hist && (
                  <div className="hist-block">
                    <div className="mini-head">{tr('histogram')}</div>
                    <div className="hist-bars">
                      {(() => {
                        const peak = Math.max(...hist.hist, 1)
                        return hist.hist.map((v, i) => (
                          <i key={i} style={{ height: `${Math.max(4, (v / peak) * 100)}%` }} />
                        ))
                      })()}
                    </div>
                    <em>
                      {hist.min.toFixed(0)} … {hist.max.toFixed(0)} HU
                    </em>
                  </div>
                )}
                <div className="meta-block">
                  <div>
                    <span>{tr('tbMeasure')}</span>
                    <strong>{activePane?.measurements.length ?? 0}</strong>
                  </div>
                </div>
                <button type="button" className="side-ai-btn" onClick={() => setAiOpen(true)}>
                  ✦ {tr('ai')}
                </button>
                <p className="note">{tr('disclaimer')}</p>
                {infoOpen && (
                  <div className="dicom-info nested-info">
                    <div className="mini-head">{tr('infoPanel')}</div>
                    <dl>
                      {[
                        ['PatientName', activeStudy.patientName],
                        ['PatientID', activeStudy.patientId],
                        ['PatientSex', activeStudy.patientSex],
                        ['PatientAge', activeStudy.patientAge],
                        ['StudyDate', activeStudy.studyDate],
                        ['StudyTime', activeStudy.studyTime],
                        ['StudyDescription', activeStudy.studyDescription],
                        ['AccessionNumber', activeStudy.accessionNumber],
                        ['Modality', activeStudy.modality],
                        ['ReferringPhysician', activeStudy.referringPhysician],
                        ['InstitutionName', activeStudy.institution],
                        [
                          'SeriesDescription',
                          activeSeries?.seriesDescription || '—',
                        ],
                        [
                          'Rows×Columns',
                          activeSeries
                            ? `${activeSeries.frames[activePane?.frameIndex || 0]?.rows}×${activeSeries.frames[activePane?.frameIndex || 0]?.columns}`
                            : '—',
                        ],
                        [
                          'PixelSpacing',
                          activeSeries
                            ? activeSeries.frames[activePane?.frameIndex || 0]?.pixelSpacing
                                .map((n) => n.toFixed(3))
                                .join('\\')
                            : '—',
                        ],
                        [
                          'WindowCenter',
                          String(
                            Math.round(
                              activePane?.viewport.wl.center ??
                                activeSeries?.frames[0]?.windowCenter ??
                                0,
                            ),
                          ),
                        ],
                        [
                          'WindowWidth',
                          String(
                            Math.round(
                              activePane?.viewport.wl.width ??
                                activeSeries?.frames[0]?.windowWidth ??
                                0,
                            ),
                          ),
                        ],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </aside>
              )}
            </div>
          )}
          {activeTab && activeStudy && activePane && (
            <footer className="viewer-footer">
              <span>
                {tr('image')} {(activePane.frameIndex || 0) + 1}/
                {activePane.mprPlane && mprVolume
                  ? planeCount(mprVolume, activePane.mprPlane)
                  : activeSeries?.frames.length || 0}
              </span>
              <span>
                {tr('series')}{' '}
                {activeSeries
                  ? `S${activeSeries.seriesNumber} · ${activeSeries.seriesDescription}`
                  : '—'}
              </span>
              <span>
                {activeSeries
                  ? `${activeSeries.frames[activePane.frameIndex]?.columns ?? '—'}×${
                      activeSeries.frames[activePane.frameIndex]?.rows ?? '—'
                    }`
                  : '—'}
              </span>
              <span>
                {tr('zoom')} {Math.round((activePane.viewport.scale || 1) * 100)}%
              </span>
              <span>
                W/L {Math.round(activePane.viewport.wl.width)} /{' '}
                {Math.round(activePane.viewport.wl.center)}
              </span>
              <span>
                {tr('footerOrient')} {activePane.viewport.rotation}°
                {activePane.viewport.hflip ? ' · H' : ''}
                {activePane.viewport.vflip ? ' · V' : ''}
              </span>
            </footer>
          )}
        </section>
      </div>

      <AssistantPanel
        lang={lang}
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        labels={{
          title: tr('aiTitle'),
          subtitle: tr('aiSubtitle'),
          placeholder: tr('aiPlaceholder'),
          send: tr('aiSend'),
          disclaimer: tr('aiDisclaimer'),
          suggestions: tr('aiSuggestions'),
          thinking: tr('aiThinking'),
        }}
      />

      {reportOpen && activeStudy && activeSeries && (
        <ReportModal
          open={reportOpen}
          data={{
            lang,
            patientName: displayName(activeStudy.patientName),
            patientId: activeStudy.patientId,
            sex: activeStudy.patientSex,
            age: activeStudy.patientAge,
            studyDesc: activeStudy.studyDescription,
            seriesDesc: activeSeries.seriesDescription,
            modality: activeSeries.modality,
            studyDate: formatDicomDate(activeStudy.studyDate),
            institution: activeStudy.institution,
            imageDataUrl: reportImage,
            anonymize: shareAnon,
          }}
          labels={{
            title: tr('reportTitle'),
            findings: tr('reportFindings'),
            impression: tr('reportImpression'),
            physician: tr('reportPhysician'),
            print: tr('reportPrint'),
            download: tr('reportDownload'),
            close: tr('reportClose'),
            findingsPlaceholder: tr('reportFindingsPh'),
            impressionPlaceholder: tr('reportImpressionPh'),
          }}
          onClose={() => setReportOpen(false)}
          onStatus={(kind) => {
            if (kind === 'printed') setStatus(tr('reportPrinted'))
            else if (kind === 'saved') setStatus(tr('reportSaved'))
          }}
        />
      )}

      <OrthancBrowser
        open={orthancOpen}
        onClose={() => setOrthancOpen(false)}
        lang={lang}
        onLoadSeries={async ({ files, label }) => {
          await ingestFiles(files, 'orthanc', label)
        }}
        labels={{
          title: tr('orthancTitle'),
          baseUrl: tr('orthancBaseUrl'),
          save: tr('orthancSave'),
          test: tr('orthancTest'),
          search: tr('orthancSearch'),
          patientName: tr('orthancPatientName'),
          patientId: tr('orthancPatientId'),
          close: tr('orthancClose'),
          empty: tr('orthancEmpty'),
          loading: tr('orthancLoading'),
          openSeries: tr('orthancOpenSeries'),
          hint: tr('orthancHint'),
          upload: tr('orthancUpload'),
          uploading: tr('orthancUploading'),
          connect: tr('orthancConnect'),
          presets: tr('orthancPresets'),
          machines: tr('orthancMachines'),
          ae: tr('orthancAe'),
          dicomPort: tr('orthancDicomPort'),
          serverIp: tr('orthancServerIp'),
          localWarn: tr('orthancLocalWarn'),
          studyDate: tr('orthancStudyDate'),
          modality: tr('orthancModality'),
          accession: tr('orthancAccession'),
          anyModality: tr('orthancAnyModality'),
        }}
      />

    </div>
  )

  function changeLayout(layout: LayoutId) {
    if (!activeTab || !activeStudy) return
    if (mprVolume) setMprVolume(null)
    const count = paneCount(layout)
    const seriesFallback =
      activeStudy.series.find((s) => s.id === activeTab.panes[0]?.seriesId) ||
      activeStudy.series[0]
    const panes = activeTab.panes.map((p) => ({
      seriesId: p.seriesId,
      frameIndex: p.mprPlane ? 0 : p.frameIndex,
      viewport: p.viewport,
      measurements: p.measurements,
    }))
    while (panes.length < count) {
      const series =
        activeStudy.series[Math.min(panes.length, activeStudy.series.length - 1)] ||
        seriesFallback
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
  frame: { rows: number; columns: number; pixels: Float32Array; min?: number; max?: number }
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
    // Prefer frame min/max so thumbs stay visible even with odd DICOM WL tags
    const min = frame.min ?? wl.center - wl.width / 2
    const max = frame.max ?? wl.center + wl.width / 2
    const span = Math.max(1e-3, max - min)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.floor((x / w) * frame.columns)
        const sy = Math.floor((y / h) * frame.rows)
        const v = frame.pixels[sy * frame.columns + sx]
        let g = ((v - min) / span) * 255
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
