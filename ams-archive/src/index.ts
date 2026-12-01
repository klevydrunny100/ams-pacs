import express from 'express'
import cors from 'cors'
import multer from 'multer'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'
import { mountDicomweb } from './dicomweb.js'
import { storeDicomBuffer } from './store.js'
import { startDimseServer } from './dimse.js'
import { listPeers, savePeers, type DicomPeer } from './peers.js'
import {
  deleteStudy,
  listInstances,
  listSeries,
  listStudies,
  stats,
  getInstanceById,
} from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8050)
const DICOM_AET = process.env.AMS_DICOM_AET || 'AMSARCHIVE'
const DICOM_PORT = Number(process.env.AMS_DICOM_PORT || 11112)
const VIEWER_URL =
  process.env.AMS_VIEWER_URL ||
  '' // empty => same-origin /viewer/

const app = express()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 512 * 1024 * 1024 } })

app.use(cors())
app.use(express.json({ limit: '2mb' }))
app.use(express.raw({ type: 'application/dicom', limit: '512mb' }))

app.get('/system', (_req, res) => {
  const s = stats()
  res.json({
    Name: 'AMS Archive',
    Version: '0.2.0',
    ApiVersion: 1,
    DatabaseVersion: 1,
    DicomAet: DICOM_AET,
    DicomPort: DICOM_PORT,
    HttpPort: PORT,
    Dimse: {
      CEcho: true,
      CStore: true,
      CFind: true,
      CGet: true,
      CMove: true,
      Worklist: 'empty',
    },
    Patients: s.patients,
    Studies: s.studies,
    Series: s.series,
    Instances: s.instances,
    StorageBytes: s.bytes,
    ViewerUrl: VIEWER_URL,
    Peers: listPeers(),
  })
})

app.get('/peers', (_req, res) => res.json(listPeers()))

app.put('/peers', (req, res) => {
  const body = req.body
  if (!Array.isArray(body)) {
    res.status(400).json({ error: 'Esperado array de peers {AET,Host,Port}' })
    return
  }
  res.json(savePeers(body as DicomPeer[]))
})

app.get('/stats', (_req, res) => res.json(stats()))

app.get('/studies', (req, res) => {
  const rows = listStudies({
    patientName: String(req.query.patientName || ''),
    patientId: String(req.query.patientId || ''),
    modality: String(req.query.modality || ''),
    limit: Number(req.query.limit || 100),
  })
  res.json(
    rows.map((r) => ({
      ID: String(r.study_uid),
      StudyInstanceUID: String(r.study_uid),
      PatientName: String(r.patient_name || ''),
      PatientID: String(r.patient_id || ''),
      StudyDate: String(r.study_date || ''),
      StudyDescription: String(r.study_desc || ''),
      Modalities: String(r.modalities || ''),
      AccessionNumber: String(r.accession || ''),
      Instances: Number(r.instances || 0),
    })),
  )
})

app.get('/studies/:studyUid/series', (req, res) => {
  res.json(
    listSeries(req.params.studyUid).map((r) => ({
      ID: String(r.series_uid),
      SeriesInstanceUID: String(r.series_uid),
      SeriesDescription: String(r.series_desc || ''),
      Modality: String(r.modality || ''),
      SeriesNumber: String(r.series_number || ''),
      Instances: Number(r.instances || 0),
    })),
  )
})

app.get('/studies/:studyUid/series/:seriesUid/instances', (req, res) => {
  res.json(
    listInstances(req.params.studyUid, req.params.seriesUid).map((r) => ({
      ID: r.id,
      SOPInstanceUID: r.sopUid,
      InstanceNumber: r.instanceNumber,
      Size: r.size,
    })),
  )
})

app.delete('/studies/:studyUid', (req, res) => {
  const n = deleteStudy(req.params.studyUid)
  res.json({ DeletedInstances: n })
})

app.get('/instances/:id/file', (req, res) => {
  const row = getInstanceById(req.params.id)
  if (!row) {
    res.status(404).json({ error: 'not found' })
    return
  }
  res.setHeader('Content-Type', 'application/dicom')
  fs.createReadStream(row.filePath).pipe(res)
})

app.post('/instances', upload.single('file'), (req, res) => {
  try {
    let buf: Buffer | null = null
    if (Buffer.isBuffer(req.body) && req.body.length) buf = req.body
    else if (req.file?.buffer) buf = req.file.buffer
    if (!buf?.length) {
      res.status(400).json({ error: 'Envie um ficheiro DICOM (raw ou multipart file)' })
      return
    }
    res.json(storeDicomBuffer(buf))
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/tools/upload', upload.array('files', 5000), (req, res) => {
  const files = (req.files as Array<{ originalname: string; buffer: Buffer }>) || []
  const results: unknown[] = []
  const errors: string[] = []
  for (const f of files) {
    try {
      if (/\.zip$/i.test(f.originalname)) {
        const entries = unzipSync(new Uint8Array(f.buffer))
        for (const [name, data] of Object.entries(entries)) {
          if (name.endsWith('/')) continue
          try {
            results.push(storeDicomBuffer(Buffer.from(data)))
          } catch (e) {
            errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`)
          }
        }
      } else {
        results.push(storeDicomBuffer(f.buffer))
      }
    } catch (e) {
      errors.push(`${f.originalname}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  res.json({ ok: results.length, errors, results })
})

app.get('/viewer-link', (req, res) => {
  const studyUid = String(req.query.studyUid || '')
  const seriesUid = String(req.query.seriesUid || '')
  if (!studyUid) {
    res.status(400).json({ error: 'studyUid required' })
    return
  }
  const host = `${req.protocol}://${req.get('host')}`
  const viewerBase = VIEWER_URL || `${host}/viewer/`
  const base = new URL(viewerBase, host)
  base.searchParams.set('orthancStudy', studyUid)
  if (seriesUid) base.searchParams.set('orthancSeries', seriesUid)
  base.searchParams.set('dicomweb', `${host}/dicom-web`)
  res.json({ url: base.toString() })
})

mountDicomweb(app)

app.use(express.static(path.join(__dirname, '../public')))

app.get('/{*path}', (_req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'))
})

async function main() {
  try {
    await startDimseServer({ port: DICOM_PORT, aet: DICOM_AET })
  } catch (e) {
    console.error(
      `[DIMSE] Não foi possível abrir a porta ${DICOM_PORT}. Sem SCP DICOM o arquivo não serve modalidades.`,
      e,
    )
    process.exit(1)
  }

  app.listen(PORT, () => {
    console.log(`AMS Archive on http://127.0.0.1:${PORT}`)
    console.log(`DICOM SCP    ${DICOM_AET} @ 0.0.0.0:${DICOM_PORT}`)
    console.log(`DICOMweb     http://127.0.0.1:${PORT}/dicom-web/studies`)
    console.log(`UI           http://127.0.0.1:${PORT}/`)
  })
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
