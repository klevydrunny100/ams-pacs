import fs from 'node:fs'
import path from 'node:path'
import { parseDicom, orthancStyleId } from './dicom.js'
import { dicomDir, upsertInstance, getInstanceBySop } from './db.js'

export function storeDicomBuffer(buf: Buffer) {
  const meta = parseDicom(buf)
  const existing = getInstanceBySop(meta.sopUid)
  const id = existing?.id || orthancStyleId(meta.sopUid)
  const studyDir = path.join(dicomDir(), meta.studyUid)
  const seriesDir = path.join(studyDir, meta.seriesUid)
  fs.mkdirSync(seriesDir, { recursive: true })
  const filePath = path.join(seriesDir, `${meta.sopUid}.dcm`)
  fs.writeFileSync(filePath, buf)
  upsertInstance({
    id,
    sopUid: meta.sopUid,
    studyUid: meta.studyUid,
    seriesUid: meta.seriesUid,
    patientId: meta.patientId,
    patientName: meta.patientName,
    studyDate: meta.studyDate,
    studyDesc: meta.studyDesc,
    seriesDesc: meta.seriesDesc,
    modality: meta.modality,
    seriesNumber: meta.seriesNumber,
    instanceNumber: meta.instanceNumber,
    accession: meta.accession,
    filePath,
    size: buf.length,
  })
  return {
    ID: id,
    Status: existing ? 'AlreadyStored' : 'Success',
    Path: `/instances/${id}`,
    ParentStudy: orthancStyleId('study', meta.studyUid),
    ParentSeries: orthancStyleId('series', meta.seriesUid),
    ParentPatient: orthancStyleId('patient', meta.patientId || meta.patientName || meta.studyUid),
    studyUid: meta.studyUid,
    seriesUid: meta.seriesUid,
    sopUid: meta.sopUid,
  }
}
