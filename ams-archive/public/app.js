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

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

document.querySelectorAll('.oe-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.oe-tab').forEach((t) => t.classList.remove('active'))
    document.querySelectorAll('.oe-page').forEach((p) => p.classList.remove('active'))
    tab.classList.add('active')
    document.getElementById(`page-${tab.dataset.tab}`).classList.add('active')
  })
})

async function refreshStats() {
  const s = await j('/stats')
  statsEl.textContent = `${s.patients} pacientes · ${s.studies} estudos · ${s.series} séries · ${s.instances} imagens`
}

async function refreshSystem() {
  const sys = await j('/system')
  const host = location.hostname || '127.0.0.1'
  dimseInfo.innerHTML = `
    <div><dt>AET</dt><dd>${esc(sys.DicomAet)}</dd></div>
    <div><dt>Host</dt><dd>${esc(host)}</dd></div>
    <div><dt>Porta</dt><dd>${esc(sys.DicomPort)}</dd></div>
    <div><dt>Serviços</dt><dd>C-ECHO · C-STORE · C-FIND · C-GET · C-MOVE</dd></div>
  `
  peers = sys.Peers || (await j('/peers'))
  renderPeers()
}

function renderPeers() {
  peersEl.innerHTML = ''
  if (!peers.length) {
    peersEl.innerHTML = `<tr><td colspan="4" class="oe-muted">Nenhum peer configurado</td></tr>`
    return
  }
  for (const p of peers) {
    const tr = document.createElement('tr')
    tr.innerHTML = `
      <td class="mono">${esc(p.AET)}</td>
      <td class="mono">${esc(p.Host)}</td>
      <td class="mono">${esc(p.Port)}</td>
      <td class="actions">
        <button type="button" class="oe-btn oe-btn-sm oe-btn-danger" data-del>Remover</button>
      </td>`
    tr.querySelector('[data-del]').onclick = async () => {
      peers = peers.filter((x) => !(x.AET === p.AET && x.Host === p.Host && x.Port === p.Port))
      peers = await j('/peers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(peers),
      })
      renderPeers()
    }
    peersEl.appendChild(tr)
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
    studiesEl.innerHTML = `<tr><td colspan="7" class="oe-muted">Nenhum estudo encontrado</td></tr>`
    return
  }
  for (const st of rows) {
    const tr = document.createElement('tr')
    if (selectedStudy === st.StudyInstanceUID) tr.classList.add('active')
    tr.innerHTML = `
      <td><strong>${esc(st.PatientName || '(sem nome)')}</strong></td>
      <td class="mono">${esc(st.PatientID || '—')}</td>
      <td class="mono">${esc(st.StudyDate || '————')}</td>
      <td>${esc(st.Modalities || '?')}</td>
      <td>${esc(st.StudyDescription || '')}</td>
      <td class="mono">${esc(st.Instances)}</td>
      <td class="actions">
        <button type="button" class="oe-btn oe-btn-sm" data-open>Abrir</button>
        <button type="button" class="oe-btn oe-btn-sm oe-btn-danger" data-del>Apagar</button>
      </td>`
    tr.onclick = (ev) => {
      if (ev.target.closest('button')) return
      openStudy(st.StudyInstanceUID)
    }
    tr.querySelector('[data-open]').onclick = (ev) => {
      ev.stopPropagation()
      openStudy(st.StudyInstanceUID)
    }
    tr.querySelector('[data-del]').onclick = async (ev) => {
      ev.stopPropagation()
      if (!confirm('Apagar este estudo do arquivo?')) return
      await j(`/studies/${encodeURIComponent(st.StudyInstanceUID)}`, { method: 'DELETE' })
      selectedStudy = null
      seriesEl.className = 'oe-empty'
      seriesEl.textContent = 'Seleccione um estudo na tabela.'
      await refreshStats()
      await loadStudies()
    }
    studiesEl.appendChild(tr)
  }
}

async function openStudy(studyUid) {
  selectedStudy = studyUid
  await loadStudies()
  const rows = await j(`/studies/${encodeURIComponent(studyUid)}/series`)
  seriesEl.className = ''
  if (!rows.length) {
    seriesEl.className = 'oe-empty'
    seriesEl.textContent = 'Sem séries neste estudo'
    return
  }
  const ul = document.createElement('ul')
  ul.className = 'oe-series'
  for (const se of rows) {
    const li = document.createElement('li')
    li.innerHTML = `
      <div>
        <div class="title">${esc(se.Modality || '?')} · ${esc(se.SeriesDescription || se.SeriesNumber || 'Série')}</div>
        <div class="meta">${esc(se.Instances)} imagens · #${esc(se.SeriesNumber || '—')}</div>
      </div>
      <button type="button" class="oe-btn oe-btn-primary oe-btn-sm" data-ams>Abrir no AMS PACS</button>`
    li.querySelector('[data-ams]').onclick = async () => {
      const link = await j(
        `/viewer-link?studyUid=${encodeURIComponent(studyUid)}&seriesUid=${encodeURIComponent(se.SeriesInstanceUID)}`,
      )
      window.open(link.url, '_blank')
    }
    ul.appendChild(li)
  }
  seriesEl.innerHTML = ''
  seriesEl.appendChild(ul)
}

document.getElementById('searchForm').onsubmit = (e) => {
  e.preventDefault()
  loadStudies()
}
document.getElementById('btnReload').onclick = () => {
  refreshStats()
  loadStudies()
}

document.getElementById('uploadForm').onsubmit = async (e) => {
  e.preventDefault()
  const input = document.getElementById('fileInput')
  if (!input.files?.length) return
  const fd = new FormData()
  for (const f of input.files) fd.append('files', f)
  uploadStatus.hidden = false
  uploadStatus.textContent = 'A carregar…'
  try {
    const out = await j('/tools/upload', { method: 'POST', body: fd })
    uploadStatus.textContent =
      `OK: ${out.ok} ficheiro(s)` + (out.errors?.length ? `\nFalhas: ${out.errors.length}` : '')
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
