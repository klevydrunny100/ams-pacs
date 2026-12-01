import type { Express, Request, Response } from 'express'
import fs from 'node:fs'
import { listStudies, listSeries, listInstances, getInstanceBySop } from './db.js'

function qidoTag(vr: string, value: string | number | string[]) {
  const values = Array.isArray(value) ? value : [value]
  if (vr === 'PN') {
    return {
      vr,
      Value: values.map((v) => ({ Alphabetic: String(v) })),
    }
  }
  return { vr, Value: values.map(String) }
}

export function mountDicomweb(app: Express) {
  app.get('/dicom-web/studies', (req, res) => {
    const rows = listStudies({
      patientName: String(req.query.PatientName || ''),
      patientId: String(req.query.PatientID || ''),
      modality: String(req.query.ModalitiesInStudy || req.query.Modality || ''),
      limit: Number(req.query.limit || 40),
    })
    const out = rows.map((r) => ({
      '0020000D': qidoTag('UI', String(r.study_uid)),
      '00100010': qidoTag('PN', String(r.patient_name || '')),
      '00100020': qidoTag('LO', String(r.patient_id || '')),
      '00080020': qidoTag('DA', String(r.study_date || '')),
      '00081030': qidoTag('LO', String(r.study_desc || '')),
      '00080061': qidoTag('CS', String(r.modalities || '')),
      '00080050': qidoTag('SH', String(r.accession || '')),
      '00201208': qidoTag('IS', Number(r.instances || 0)),
    }))
    res.type('application/dicom+json').json(out)
  })

  app.get('/dicom-web/studies/:studyUid/series', (req, res) => {
    const rows = listSeries(req.params.studyUid)
    const out = rows.map((r) => ({
      '0020000E': qidoTag('UI', String(r.series_uid)),
      '00200011': qidoTag('IS', String(r.series_number || '')),
      '0008103E': qidoTag('LO', String(r.series_desc || '')),
      '00080060': qidoTag('CS', String(r.modality || '')),
      '00201209': qidoTag('IS', Number(r.instances || 0)),
    }))
    res.type('application/dicom+json').json(out)
  })

  app.get('/dicom-web/studies/:studyUid/series/:seriesUid/metadata', (req, res) => {
    const rows = listInstances(req.params.studyUid, req.params.seriesUid)
    const out = rows.map((r) => ({
      '00080018': qidoTag('UI', r.sopUid),
      '0020000D': qidoTag('UI', r.studyUid),
      '0020000E': qidoTag('UI', r.seriesUid),
      '00200013': qidoTag('IS', r.instanceNumber),
      '00080060': qidoTag('CS', r.modality),
    }))
    res.type('application/dicom+json').json(out)
  })

  app.get(
    '/dicom-web/studies/:studyUid/series/:seriesUid/instances/:sopUid',
    (req: Request, res: Response) => {
      const studyUid = String(req.params.studyUid)
      const seriesUid = String(req.params.seriesUid)
      const sopUid = String(req.params.sopUid)
      const row = getInstanceBySop(sopUid)
      if (!row || row.studyUid !== studyUid || row.seriesUid !== seriesUid) {
        res.status(404).json({ error: 'Instance not found' })
        return
      }
      res.setHeader('Content-Type', 'application/dicom')
      res.setHeader('Content-Disposition', `attachment; filename="${row.sopUid}.dcm"`)
      fs.createReadStream(row.filePath).pipe(res)
    },
  )
}
