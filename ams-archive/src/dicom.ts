import dicomParser from 'dicom-parser'
import crypto from 'node:crypto'

function tag(ds: dicomParser.DataSet, tagId: string): string {
  try {
    const v = ds.string(tagId)
    return v == null ? '' : String(v).trim()
  } catch {
    return ''
  }
}

export type ParsedDicom = {
  sopUid: string
  studyUid: string
  seriesUid: string
  patientId: string
  patientName: string
  studyDate: string
  studyDesc: string
  seriesDesc: string
  modality: string
  seriesNumber: string
  instanceNumber: number
  accession: string
}

export function parseDicom(buf: Buffer): ParsedDicom {
  const ds = dicomParser.parseDicom(new Uint8Array(buf))
  const sopUid = tag(ds, 'x00080018')
  const studyUid = tag(ds, 'x0020000d')
  const seriesUid = tag(ds, 'x0020000e')
  if (!sopUid || !studyUid || !seriesUid) {
    throw new Error('DICOM sem SOP/Study/Series UID')
  }
  const inst = Number(tag(ds, 'x00200013') || '0')
  return {
    sopUid,
    studyUid,
    seriesUid,
    patientId: tag(ds, 'x00100020'),
    patientName: tag(ds, 'x00100010'),
    studyDate: tag(ds, 'x00080020'),
    studyDesc: tag(ds, 'x00081030'),
    seriesDesc: tag(ds, 'x0008103e'),
    modality: tag(ds, 'x00080060'),
    seriesNumber: tag(ds, 'x00200011'),
    instanceNumber: Number.isFinite(inst) ? inst : 0,
    accession: tag(ds, 'x00080050'),
  }
}

export function orthancStyleId(...parts: string[]) {
  const h = crypto.createHash('sha1').update(parts.join('|')).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 16)}-${h.slice(16, 24)}-${h.slice(24, 32)}-${h.slice(32, 40)}`
}
