import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

export type InstanceRow = {
  id: string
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
  filePath: string
  size: number
  createdAt: string
}

const DATA_DIR = process.env.AMS_ARCHIVE_DATA || path.resolve('data')
const DB_PATH = path.join(DATA_DIR, 'ams-archive.sqlite')

fs.mkdirSync(path.join(DATA_DIR, 'dicom'), { recursive: true })

export const db = new Database(DB_PATH)
db.pragma('journal_mode = WAL')

db.exec(`
CREATE TABLE IF NOT EXISTS instances (
  id TEXT PRIMARY KEY,
  sop_uid TEXT NOT NULL UNIQUE,
  study_uid TEXT NOT NULL,
  series_uid TEXT NOT NULL,
  patient_id TEXT NOT NULL DEFAULT '',
  patient_name TEXT NOT NULL DEFAULT '',
  study_date TEXT NOT NULL DEFAULT '',
  study_desc TEXT NOT NULL DEFAULT '',
  series_desc TEXT NOT NULL DEFAULT '',
  modality TEXT NOT NULL DEFAULT '',
  series_number TEXT NOT NULL DEFAULT '',
  instance_number INTEGER NOT NULL DEFAULT 0,
  accession TEXT NOT NULL DEFAULT '',
  file_path TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_study ON instances(study_uid);
CREATE INDEX IF NOT EXISTS idx_series ON instances(series_uid);
CREATE INDEX IF NOT EXISTS idx_patient ON instances(patient_id);
CREATE INDEX IF NOT EXISTS idx_patient_name ON instances(patient_name);
`)

export function dataDir() {
  return DATA_DIR
}

export function dicomDir() {
  return path.join(DATA_DIR, 'dicom')
}

function mapRow(r: Record<string, unknown>): InstanceRow {
  return {
    id: String(r.id),
    sopUid: String(r.sop_uid),
    studyUid: String(r.study_uid),
    seriesUid: String(r.series_uid),
    patientId: String(r.patient_id),
    patientName: String(r.patient_name),
    studyDate: String(r.study_date),
    studyDesc: String(r.study_desc),
    seriesDesc: String(r.series_desc),
    modality: String(r.modality),
    seriesNumber: String(r.series_number),
    instanceNumber: Number(r.instance_number || 0),
    accession: String(r.accession),
    filePath: String(r.file_path),
    size: Number(r.size || 0),
    createdAt: String(r.created_at),
  }
}

export function upsertInstance(row: Omit<InstanceRow, 'createdAt'> & { createdAt?: string }) {
  const createdAt = row.createdAt || new Date().toISOString()
  db.prepare(
    `INSERT INTO instances (
      id, sop_uid, study_uid, series_uid, patient_id, patient_name, study_date, study_desc,
      series_desc, modality, series_number, instance_number, accession, file_path, size, created_at
    ) VALUES (
      @id, @sopUid, @studyUid, @seriesUid, @patientId, @patientName, @studyDate, @studyDesc,
      @seriesDesc, @modality, @seriesNumber, @instanceNumber, @accession, @filePath, @size, @createdAt
    )
    ON CONFLICT(sop_uid) DO UPDATE SET
      file_path=excluded.file_path,
      size=excluded.size,
      study_desc=excluded.study_desc,
      series_desc=excluded.series_desc,
      modality=excluded.modality`,
  ).run({ ...row, createdAt })
}

export function getInstanceById(id: string) {
  const r = db.prepare('SELECT * FROM instances WHERE id = ?').get(id)
  return r ? mapRow(r as Record<string, unknown>) : null
}

export function getInstanceBySop(sopUid: string) {
  const r = db.prepare('SELECT * FROM instances WHERE sop_uid = ?').get(sopUid)
  return r ? mapRow(r as Record<string, unknown>) : null
}

export function listStudies(q: {
  patientName?: string
  patientId?: string
  modality?: string
  limit?: number
}) {
  const where: string[] = []
  const params: unknown[] = []
  if (q.patientName) {
    where.push('patient_name LIKE ?')
    params.push(`%${q.patientName}%`)
  }
  if (q.patientId) {
    where.push('patient_id LIKE ?')
    params.push(`%${q.patientId}%`)
  }
  if (q.modality) {
    where.push('modality = ?')
    params.push(q.modality)
  }
  const sql = `
    SELECT study_uid, patient_id, patient_name, study_date, study_desc, accession,
           GROUP_CONCAT(DISTINCT modality) AS modalities,
           COUNT(*) AS instances
    FROM instances
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    GROUP BY study_uid
    ORDER BY study_date DESC, patient_name ASC
    LIMIT ?
  `
  params.push(q.limit ?? 100)
  return db.prepare(sql).all(...params) as Array<Record<string, unknown>>
}

export function listSeries(studyUid: string) {
  return db
    .prepare(
      `SELECT series_uid, series_desc, modality, series_number, COUNT(*) AS instances
       FROM instances WHERE study_uid = ?
       GROUP BY series_uid
       ORDER BY CAST(series_number AS INTEGER), series_uid`,
    )
    .all(studyUid) as Array<Record<string, unknown>>
}

export function listInstances(studyUid: string, seriesUid: string) {
  return db
    .prepare(
      `SELECT * FROM instances WHERE study_uid = ? AND series_uid = ?
       ORDER BY instance_number, sop_uid`,
    )
    .all(studyUid, seriesUid)
    .map((r) => mapRow(r as Record<string, unknown>))
}

/** Resolve instances for DIMSE C-GET / C-MOVE by QR level. */
export function queryInstances(q: {
  studyUid?: string
  seriesUid?: string
  sopUid?: string
}) {
  const where: string[] = []
  const params: unknown[] = []
  if (q.studyUid) {
    where.push('study_uid = ?')
    params.push(q.studyUid)
  }
  if (q.seriesUid) {
    where.push('series_uid = ?')
    params.push(q.seriesUid)
  }
  if (q.sopUid) {
    where.push('sop_uid = ?')
    params.push(q.sopUid)
  }
  if (!where.length) return [] as InstanceRow[]
  return db
    .prepare(
      `SELECT * FROM instances WHERE ${where.join(' AND ')}
       ORDER BY study_uid, series_uid, instance_number, sop_uid`,
    )
    .all(...params)
    .map((r) => mapRow(r as Record<string, unknown>))
}

export function deleteStudy(studyUid: string) {
  const rows = db
    .prepare('SELECT id, file_path FROM instances WHERE study_uid = ?')
    .all(studyUid) as Array<{ id: string; file_path: string }>
  for (const r of rows) {
    try {
      fs.unlinkSync(r.file_path)
    } catch {
      /* ignore */
    }
  }
  db.prepare('DELETE FROM instances WHERE study_uid = ?').run(studyUid)
  return rows.length
}

export function stats() {
  const row = db
    .prepare(
      `SELECT
         COUNT(DISTINCT patient_id) AS patients,
         COUNT(DISTINCT study_uid) AS studies,
         COUNT(DISTINCT series_uid) AS series,
         COUNT(*) AS instances,
         COALESCE(SUM(size),0) AS bytes
       FROM instances`,
    )
    .get() as Record<string, number>
  return row
}
