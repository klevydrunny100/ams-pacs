// dcmjs-dimse Scp tipagens são estritas demais para overrides async — runtime OK
// @ts-nocheck
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { storeDicomBuffer } from './store.js'
import { listStudies, listSeries, listInstances, queryInstances } from './db.js'
import { findPeer } from './peers.js'

const require = createRequire(import.meta.url)
const dcmjsDimse = require('dcmjs-dimse') as typeof import('dcmjs-dimse')

const { Dataset, Server, Scp, Transcoding, Client } = dcmjsDimse
const {
  CEchoResponse,
  CFindResponse,
  CStoreResponse,
  CMoveResponse,
  CGetResponse,
} = dcmjsDimse.responses
const { CStoreRequest } = dcmjsDimse.requests
const {
  Status,
  PresentationContextResult,
  TransferSyntax,
  SopClass,
  StorageClass,
} = dcmjsDimse.constants

export type DimseOptions = {
  port: number
  aet: string
}

const ACCEPTED_TS = [
  TransferSyntax.ImplicitVRLittleEndian,
  TransferSyntax.ExplicitVRLittleEndian,
  TransferSyntax.ExplicitVRBigEndian,
  TransferSyntax.RleLossless,
  TransferSyntax.JpegBaseline,
  TransferSyntax.JpegLossless,
  TransferSyntax.JpegLsLossless,
  TransferSyntax.JpegLsLossy,
  TransferSyntax.Jpeg2000Lossless,
  TransferSyntax.Jpeg2000Lossy,
]

const STORAGE_UIDS = new Set<string>(Object.values(StorageClass) as string[])

const PATIENT_ROOT_FIND = '1.2.840.10008.5.1.4.1.2.1.1'
const PATIENT_ROOT_MOVE = '1.2.840.10008.5.1.4.1.2.1.2'
const PATIENT_ROOT_GET = '1.2.840.10008.5.1.4.1.2.1.3'

function wild(value: string | undefined, query: string | undefined) {
  if (!query || query === '*') return true
  const q = query.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
  return new RegExp(`^${q}$`, 'i').test(value || '')
}

function elem(ds: InstanceType<typeof Dataset> | undefined, key: string): string {
  if (!ds) return ''
  try {
    const v = ds.getElement(key)
    if (v == null || v === '') {
      const all = ds.getElements() as Record<string, unknown>
      const raw = all[key]
      if (raw == null) return ''
      if (typeof raw === 'object' && raw !== null && 'Alphabetic' in (raw as object)) {
        return String((raw as { Alphabetic?: string }).Alphabetic || '')
      }
      if (Array.isArray(raw)) return String(raw[0] ?? '')
      return String(raw)
    }
    return String(v)
  } catch {
    return ''
  }
}

function datasetToBuffer(dataset: InstanceType<typeof Dataset>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const tmp = path.join(
      os.tmpdir(),
      `ams-dimse-${Date.now()}-${Math.random().toString(16).slice(2)}.dcm`,
    )
    dataset.toFile(tmp, (err?: Error) => {
      if (err) {
        reject(err)
        return
      }
      try {
        const buf = fs.readFileSync(tmp)
        fs.unlinkSync(tmp)
        resolve(buf)
      } catch (e) {
        reject(e)
      }
    })
  })
}

function matchInstances(request: { getDataset?: () => InstanceType<typeof Dataset> }) {
  const ds = request.getDataset?.()
  const level = (elem(ds, 'QueryRetrieveLevel') || 'STUDY').toUpperCase()
  const studyUid = elem(ds, 'StudyInstanceUID')
  const seriesUid = elem(ds, 'SeriesInstanceUID')
  const sopUid = elem(ds, 'SOPInstanceUID')
  if (level === 'IMAGE' || level === 'INSTANCE') {
    return queryInstances({ studyUid, seriesUid, sopUid: sopUid || undefined })
  }
  if (level === 'SERIES') {
    return queryInstances({ studyUid, seriesUid: seriesUid || undefined })
  }
  return queryInstances({ studyUid: studyUid || undefined })
}

function sendToPeer(
  peer: { AET: string; Host: string; Port: number },
  callingAet: string,
  filePaths: string[],
): Promise<{ completed: number; failures: number }> {
  return new Promise((resolve) => {
    if (!filePaths.length) {
      resolve({ completed: 0, failures: 0 })
      return
    }
    const client = new Client()
    let completed = 0
    let failures = 0
    for (const filePath of filePaths) {
      const req = new CStoreRequest(filePath)
      req.on('response', (response: { getStatus: () => number }) => {
        if (response.getStatus() === Status.Success) completed += 1
        else failures += 1
      })
      client.addRequest(req)
    }
    client.on('closed', () => resolve({ completed, failures }))
    client.on('networkError', () => resolve({ completed, failures: failures + (filePaths.length - completed - failures) }))
    try {
      client.send(peer.Host, peer.Port, callingAet, peer.AET)
    } catch {
      resolve({ completed: 0, failures: filePaths.length })
    }
  })
}

export async function startDimseServer(opts: DimseOptions) {
  try {
    await Transcoding.initializeAsync()
  } catch (e) {
    console.warn('[DIMSE] Transcoding init falhou — a continuar só com TS não encapsulados', e)
  }

  class AmsScp extends Scp {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    association: any

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    associationRequested(association: any) {
      this.association = association
      const called = String(association.getCalledAeTitle() || '')
      if (
        called &&
        called !== opts.aet &&
        called !== 'ANY-SCP' &&
        called !== 'ORTHANC' &&
        called !== 'AMSARCHIVE'
      ) {
        console.warn(`[DIMSE] Called AET "${called}" (esperado ${opts.aet}) — a aceitar na mesma`)
      }

      // Respeitar o Max PDU do cliente (dcmtk default 16 KiB) — senão C-GET/C-STORE rebenta
      const clientMax = Number(association.getMaxPduLength?.() || 16384)
      association.setMaxPduLength(Math.min(Math.max(clientMax, 4096), 65536))

      const contexts = association.getPresentationContexts()
      for (const c of contexts) {
        const context = association.getPresentationContext(c.id)
        const abstract = context.getAbstractSyntaxUid() as string
        const acceptAbstract =
          abstract === SopClass.Verification ||
          abstract === SopClass.StudyRootQueryRetrieveInformationModelFind ||
          abstract === SopClass.StudyRootQueryRetrieveInformationModelMove ||
          abstract === SopClass.StudyRootQueryRetrieveInformationModelGet ||
          abstract === SopClass.ModalityWorklistInformationModelFind ||
          abstract === PATIENT_ROOT_FIND ||
          abstract === PATIENT_ROOT_MOVE ||
          abstract === PATIENT_ROOT_GET ||
          STORAGE_UIDS.has(abstract) ||
          // Aceitar Storage SOP Classes fora do enum (como Orthanc)
          abstract.startsWith('1.2.840.10008.5.1.4.1.1.')

        if (!acceptAbstract) {
          context.setResult(PresentationContextResult.RejectAbstractSyntaxNotSupported)
          continue
        }

        const transferSyntaxes = context.getTransferSyntaxUids() as string[]
        const preferred = ACCEPTED_TS.find((ts) => transferSyntaxes.includes(ts))
        if (preferred) {
          context.setResult(PresentationContextResult.Accept, preferred)
        } else if (transferSyntaxes[0]) {
          context.setResult(PresentationContextResult.Accept, transferSyntaxes[0])
        } else {
          context.setResult(PresentationContextResult.RejectTransferSyntaxesNotSupported)
        }
      }
      this.sendAssociationAccept()
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cEchoRequest(request: any, callback: (r: any) => void) {
      const response = CEchoResponse.fromRequest(request)
      response.setStatus(Status.Success)
      callback(response)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async cStoreRequest(request: any, callback: (r: any) => void) {
      const response = CStoreResponse.fromRequest(request)
      try {
        const ds = request.getDataset()
        const buf = await datasetToBuffer(ds)
        storeDicomBuffer(buf)
        response.setStatus(Status.Success)
        console.log(
          `[DIMSE] C-STORE OK (${buf.length} bytes) de ${this.association?.getCallingAeTitle?.() || '?'}`,
        )
      } catch (e) {
        console.error('[DIMSE] C-STORE falhou', e)
        response.setStatus(Status.ProcessingFailure)
      }
      callback(response)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cFindRequest(request: any, callback: (r: any) => void) {
      const responses: any[] = []
      try {
        const ds = request.getDataset()
        const level = (elem(ds, 'QueryRetrieveLevel') || 'STUDY').toUpperCase()
        const patientName = elem(ds, 'PatientName')
        const patientId = elem(ds, 'PatientID')
        const modality = elem(ds, 'ModalitiesInStudy') || elem(ds, 'Modality')
        const studyUidQ = elem(ds, 'StudyInstanceUID')
        const affected = request.getAffectedSopClassUid?.() as string | undefined

        if (affected === SopClass.ModalityWorklistInformationModelFind || level === 'WORKLIST') {
          // Worklist vazio (Success sem Pending) — modalidades só de envio funcionam
        } else if (level === 'SERIES') {
          const studyUid = studyUidQ
          const series = studyUid ? listSeries(studyUid) : []
          for (const s of series) {
            if (modality && !wild(String(s.modality), modality)) continue
            const pending = CFindResponse.fromRequest(request)
            pending.setDataset(
              new Dataset({
                QueryRetrieveLevel: 'SERIES',
                StudyInstanceUID: studyUid,
                SeriesInstanceUID: String(s.series_uid),
                SeriesDescription: String(s.series_desc || ''),
                Modality: String(s.modality || ''),
                SeriesNumber: String(s.series_number || ''),
                NumberOfSeriesRelatedInstances: String(s.instances || 0),
              }),
            )
            pending.setStatus(Status.Pending)
            responses.push(pending)
          }
        } else if (level === 'IMAGE' || level === 'INSTANCE') {
          const studyUid = studyUidQ
          const seriesUid = elem(ds, 'SeriesInstanceUID')
          const instances = studyUid && seriesUid ? listInstances(studyUid, seriesUid) : []
          for (const inst of instances) {
            const pending = CFindResponse.fromRequest(request)
            pending.setDataset(
              new Dataset({
                QueryRetrieveLevel: 'IMAGE',
                StudyInstanceUID: inst.studyUid,
                SeriesInstanceUID: inst.seriesUid,
                SOPInstanceUID: inst.sopUid,
                InstanceNumber: String(inst.instanceNumber),
              }),
            )
            pending.setStatus(Status.Pending)
            responses.push(pending)
          }
        } else {
          const studies = listStudies({
            patientName:
              patientName && patientName !== '*' ? patientName.replace(/\*/g, '') : undefined,
            patientId: patientId && patientId !== '*' ? patientId.replace(/\*/g, '') : undefined,
            modality: modality && modality !== '*' ? modality : undefined,
            limit: 500,
          })
          for (const st of studies) {
            if (studyUidQ && studyUidQ !== '*' && String(st.study_uid) !== studyUidQ) continue
            if (patientName && !wild(String(st.patient_name), patientName)) continue
            if (patientId && !wild(String(st.patient_id), patientId)) continue
            const pending = CFindResponse.fromRequest(request)
            pending.setDataset(
              new Dataset({
                QueryRetrieveLevel: 'STUDY',
                PatientName: String(st.patient_name || ''),
                PatientID: String(st.patient_id || ''),
                StudyDate: String(st.study_date || ''),
                StudyDescription: String(st.study_desc || ''),
                StudyInstanceUID: String(st.study_uid),
                AccessionNumber: String(st.accession || ''),
                ModalitiesInStudy: String(st.modalities || ''),
                NumberOfStudyRelatedInstances: String(st.instances || 0),
              }),
            )
            pending.setStatus(Status.Pending)
            responses.push(pending)
          }
        }
      } catch (e) {
        console.error('[DIMSE] C-FIND falhou', e)
      }
      const finalResponse = CFindResponse.fromRequest(request)
      finalResponse.setStatus(Status.Success)
      responses.push(finalResponse)
      callback(responses)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async cGetRequest(request: any, callback: (r: any) => void) {
      const instances = matchInstances(request)
      let completed = 0
      let failures = 0
      for (const inst of instances) {
        try {
          this.sendRequests(new CStoreRequest(inst.filePath))
          completed += 1
        } catch (e) {
          failures += 1
          console.error('[DIMSE] C-GET store falhou', e)
        }
      }
      const finalResponse = CGetResponse.fromRequest(request)
      finalResponse.setRemaining(0)
      finalResponse.setCompleted(completed)
      finalResponse.setFailures(failures)
      finalResponse.setWarnings(0)
      finalResponse.setStatus(failures && !completed ? Status.ProcessingFailure : Status.Success)
      console.log(`[DIMSE] C-GET ${completed} ok / ${failures} falhas`)
      callback([finalResponse])
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async cMoveRequest(request: any, callback: (r: any) => void) {
      const destination = elem(request.getCommandDataset?.(), 'MoveDestination')
      const peer = findPeer(destination)
      if (!peer) {
        console.warn(`[DIMSE] C-MOVE destino desconhecido: ${destination || '(vazio)'}`)
        const response = CMoveResponse.fromRequest(request)
        response.setStatus(Status.MoveDestinationUnknown)
        response.setRemaining(0)
        response.setCompleted(0)
        response.setFailures(0)
        response.setWarnings(0)
        callback([response])
        return
      }

      const instances = matchInstances(request)
      const result = await sendToPeer(peer, opts.aet, instances.map((i) => i.filePath))
      const finalResponse = CMoveResponse.fromRequest(request)
      finalResponse.setRemaining(0)
      finalResponse.setCompleted(result.completed)
      finalResponse.setFailures(result.failures)
      finalResponse.setWarnings(0)
      finalResponse.setStatus(
        result.failures && !result.completed ? Status.ProcessingFailure : Status.Success,
      )
      console.log(
        `[DIMSE] C-MOVE → ${peer.AET}@${peer.Host}:${peer.Port} ${result.completed} ok / ${result.failures} falhas`,
      )
      callback([finalResponse])
    }

    associationReleaseRequested() {
      this.sendAssociationReleaseResponse()
    }
  }

  const server = new Server(AmsScp)
  await new Promise<void>((resolve, reject) => {
    let settled = false
    server.on('listening', () => {
      if (settled) return
      settled = true
      resolve()
    })
    server.on('networkError', (e: Error) => {
      if (!settled) {
        settled = true
        reject(e)
        return
      }
      console.error('[DIMSE] networkError', e.message)
    })
    server.listen(opts.port)
  })

  console.log(`[DIMSE] SCP AET=${opts.aet} porta=${opts.port} (C-ECHO, C-STORE, C-FIND, C-GET, C-MOVE)`)
  return server
}
