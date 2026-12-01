const studiesEl = document.getElementById('studies')
const seriesEl = document.getElementById('series')
const statsEl = document.getElementById('stats')
const uploadStatus = document.getElementById('uploadStatus')
const dimseInfo = document.getElementById('dimseInfo')
const peersEl = document.getElementById('peers')

let selectedStudy = null
let peers = []

async function j(url, opts) {
  const res = await fetch(url, opts)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

async function refreshStats() {
  const s = await j('/stats')
  statsEl.textContent = `${s.patients} pacientes · ${s.studies} estudos · ${s.series} séries · ${s.instances} imagens`
}

async function refreshSystem() {
  const sys = await j('/system')
  const host = location.hostname || '127.0.0.1'
  dimseInfo.innerHTML = `
    <div><span>AET</span><code>${sys.DicomAet}</code></div>
    <div><span>Host</span><code>${host}</code></div>
    <div><span>Porta DICOM</span><code>${sys.DicomPort}</code></div>
    <div><span>Serviços</span><code>C-ECHO · C-STORE · C-FIND · C-GET · C-MOVE</code></div>
  `
  peers = sys.Peers || (await j('/peers'))
  renderPeers()
}

function renderPeers() {
  peersEl.innerHTML = ''
  if (!peers.length) {
    peersEl.textContent = 'Nenhum peer'
    peersEl.classList.add('muted')
    return
  }
  peersEl.classList.remove('muted')
  for (const p of peers) {
    const row = document.createElement('div')
    row.className = 'peer-row'
    row.innerHTML = `<code>${p.AET}</code> · ${p.Host}:${p.Port}
      <button type="button" data-del>Remover</button>`
    row.querySelector('[data-del]').onclick = async () => {
      peers = peers.filter((x) => !(x.AET === p.AET && x.Host === p.Host && x.Port === p.Port))
      peers = await j('/peers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(peers),
      })
      renderPeers()
    }
    peersEl.appendChild(row)
  }
}

document.getElementById('peerForm').onsubmit = async (e) => {
  e.preventDefault()
  const AET = document.getElementById('peerAet').value.trim()
  const Host = document.getElementById('peerHost').value.trim()
  const Port = Number(document.getElementById('peerPort').value)
  peers = await j('/peers', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([...peers.filter((p) => p.AET !== AET), { AET, Host, Port }]),
  })
  document.getElementById('peerForm').reset()
  renderPeers()
}

async function loadStudies() {
  const qs = new URLSearchParams()
  const name = document.getElementById('qName').value.trim()
  const id = document.getElementById('qId').value.trim()
  if (name) qs.set('patientName', name)
  if (id) qs.set('patientId', id)
  const rows = await j(`/studies?${qs}`)
  studiesEl.innerHTML = ''
  if (!rows.length) {
    studiesEl.innerHTML = '<div class="muted">Nenhum estudo</div>'
    return
  }
  for (const st of rows) {
    const card = document.createElement('div')
    card.className = 'card' + (selectedStudy === st.StudyInstanceUID ? ' active' : '')
    card.innerHTML = `
      <div class="title">${st.PatientName || '(sem nome)'} · ${st.PatientID || '—'}</div>
      <div class="meta">${st.StudyDate || '----'} · ${st.Modalities || '?'} · ${st.Instances} img</div>
      <div class="meta">${st.StudyDescription || ''}</div>
      <div class="actions">
        <button type="button" data-open>Séries</button>
        <button type="button" class="danger" data-del>Apagar</button>
      </div>`
    card.querySelector('[data-open]').onclick = () => openStudy(st.StudyInstanceUID)
    card.querySelector('[data-del]').onclick = async () => {
      if (!confirm('Apagar este estudo?')) return
      await j(`/studies/${encodeURIComponent(st.StudyInstanceUID)}`, { method: 'DELETE' })
      selectedStudy = null
      seriesEl.innerHTML = 'Selecciona um estudo'
      await refreshStats()
      await loadStudies()
    }
    studiesEl.appendChild(card)
  }
}

async function openStudy(studyUid) {
  selectedStudy = studyUid
  await loadStudies()
  const rows = await j(`/studies/${encodeURIComponent(studyUid)}/series`)
  seriesEl.innerHTML = ''
  if (!rows.length) {
    seriesEl.textContent = 'Sem séries'
    return
  }
  for (const se of rows) {
    const card = document.createElement('div')
    card.className = 'card'
    card.innerHTML = `
      <div class="title">${se.Modality || '?'} · ${se.SeriesDescription || se.SeriesNumber || 'Série'}</div>
      <div class="meta">${se.Instances} imagens</div>
      <div class="actions">
        <button type="button" class="open-ams" data-ams>Abrir no AMS PACS</button>
      </div>`
    card.querySelector('[data-ams]').onclick = async () => {
      const link = await j(
        `/viewer-link?studyUid=${encodeURIComponent(studyUid)}&seriesUid=${encodeURIComponent(se.SeriesInstanceUID)}`,
      )
      window.open(link.url, '_blank')
    }
    seriesEl.appendChild(card)
  }
}

document.getElementById('btnSearch').onclick = () => loadStudies()
document.getElementById('uploadForm').onsubmit = async (e) => {
  e.preventDefault()
  const input = document.getElementById('fileInput')
  if (!input.files?.length) return
  const fd = new FormData()
  for (const f of input.files) fd.append('files', f)
  uploadStatus.textContent = 'A carregar…'
  try {
    const out = await j('/tools/upload', { method: 'POST', body: fd })
    uploadStatus.textContent = `OK: ${out.ok} ficheiro(s)` + (out.errors?.length ? `\nFalhas: ${out.errors.length}` : '')
    input.value = ''
    await refreshStats()
    await loadStudies()
  } catch (err) {
    uploadStatus.textContent = String(err.message || err)
  }
}

Promise.all([refreshStats(), refreshSystem(), loadStudies()]).catch((e) => {
  statsEl.textContent = String(e.message || e)
})
