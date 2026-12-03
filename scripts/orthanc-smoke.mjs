#!/usr/bin/env node
/**
 * Real Orthanc DICOMweb smoke test (no browser).
 * Usage: node scripts/orthanc-smoke.mjs [http://127.0.0.1:8042/dicom-web]
 */
import dicomParser from 'dicom-parser'
const { parseDicom } = dicomParser
import { readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'

const BASE = (process.argv[2] || 'http://127.0.0.1:8042/dicom-web').replace(/\/$/, '')

function fail(msg) {
  console.error('FAIL:', msg)
  process.exit(1)
}

function ok(msg) {
  console.log('OK  ', msg)
}

function unwrapMultipart(buf) {
  const u8 = new Uint8Array(buf)
  const isDicom =
    u8.length >= 132 && u8[128] === 0x44 && u8[129] === 0x49 && u8[130] === 0x43 && u8[131] === 0x4d
  if (isDicom) return buf
  if (u8[0] !== 0x2d || u8[1] !== 0x2d) fail('WADO body is not multipart/DICOM')
  const marker = Buffer.from([0x0d, 0x0a, 0x0d, 0x0a])
  const start = Buffer.from(u8).indexOf(marker)
  if (start < 0) fail('multipart header end not found')
  const bodyStart = start + 4
  const endMarker = Buffer.from(u8).indexOf(Buffer.from([0x0d, 0x0a, 0x2d, 0x2d]), bodyStart)
  const end = endMarker >= 0 ? endMarker : u8.length
  return buf.slice(bodyStart, end)
}

async function main() {
  console.log('Orthanc smoke →', BASE)

  const sys = await fetch(BASE.replace(/\/dicom-web$/, '') + '/system')
  if (!sys.ok) fail(`/system HTTP ${sys.status}`)
  const system = await sys.json()
  ok(`Orthanc ${system.Name || system.Version || 'running'} AET=${system.DicomAet}`)

  const plugins = await fetch(BASE.replace(/\/dicom-web$/, '') + '/plugins')
  const pluginList = await plugins.json()
  if (!pluginList.includes('dicom-web')) {
    fail('Plugin DicomWeb ausente. Instale libOrthancDicomWeb e active DicomWeb.Enable=true')
  }
  ok(`Plugins: ${pluginList.join(', ')}`)

  const qido = await fetch(`${BASE}/studies?limit=20`, {
    headers: { Accept: 'application/dicom+json' },
  })
  if (!qido.ok) fail(`QIDO studies HTTP ${qido.status}`)
  const studies = await qido.json()
  ok(`QIDO-RS studies: ${studies.length}`)
  if (!studies.length) fail('Sem estudos — carregue DICOMs de teste no Orthanc')

  const studyUid = studies[0]['0020000D'].Value[0]
  const pn = studies[0]['00100010']?.Value?.[0]
  const patientName = typeof pn === 'object' ? pn.Alphabetic : pn
  ok(`Study ${studyUid} patient=${patientName || '?'}`)

  const seriesRes = await fetch(`${BASE}/studies/${encodeURIComponent(studyUid)}/series`, {
    headers: { Accept: 'application/dicom+json' },
  })
  if (!seriesRes.ok) fail(`QIDO series HTTP ${seriesRes.status}`)
  const series = await seriesRes.json()
  ok(`QIDO-RS series: ${series.length}`)
  const seriesUid = series[0]['0020000E'].Value[0]

  const metaRes = await fetch(
    `${BASE}/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/metadata`,
    { headers: { Accept: 'application/dicom+json' } },
  )
  if (!metaRes.ok) fail(`WADO metadata HTTP ${metaRes.status}`)
  const meta = await metaRes.json()
  ok(`WADO-RS metadata instances: ${meta.length}`)
  const sop = meta[0]['00080018'].Value[0]

  const bad = await fetch(
    `${BASE}/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/instances/${encodeURIComponent(sop)}`,
    { headers: { Accept: 'application/dicom' } },
  )
  if (bad.ok) ok('Accept application/dicom accepted (unusual for Orthanc)')
  else ok(`Accept application/dicom → ${bad.status} (esperado; Orthanc usa multipart)`)

  const wado = await fetch(
    `${BASE}/studies/${encodeURIComponent(studyUid)}/series/${encodeURIComponent(seriesUid)}/instances/${encodeURIComponent(sop)}`,
    { headers: { Accept: 'multipart/related; type="application/dicom"' } },
  )
  if (!wado.ok) fail(`WADO instance HTTP ${wado.status}`)
  const raw = await wado.arrayBuffer()
  const dicom = unwrapMultipart(raw)
  const bytes = new Uint8Array(dicom)
  if (!(bytes[128] === 0x44 && bytes[129] === 0x49 && bytes[130] === 0x43 && bytes[131] === 0x4d)) {
    fail('Extracted part is not DICOM (missing DICM)')
  }
  ok(`WADO-RS instance unwrapped: ${dicom.byteLength} bytes`)

  const ds = parseDicom(bytes)
  const rows = ds.uint16('x00280010')
  const cols = ds.uint16('x00280011')
  const modality = ds.string('x00080060')
  ok(`dicom-parser: modality=${modality} ${rows}x${cols}`)

  // STOW-RS round-trip with a tiny already-stored instance re-upload (may 409)
  const boundary = `smoke-${Date.now()}`
  const parts = []
  parts.push(Buffer.from(`--${boundary}\r\nContent-Type: application/dicom\r\n\r\n`))
  parts.push(Buffer.from(bytes))
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`))
  const stowBody = Buffer.concat(parts)
  const stow = await fetch(`${BASE}/studies`, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; type="application/dicom"; boundary="${boundary}"`,
      Accept: 'application/dicom+json',
    },
    body: stowBody,
  })
  if (stow.ok || stow.status === 409) ok(`STOW-RS HTTP ${stow.status}`)
  else {
    const t = await stow.text()
    fail(`STOW-RS HTTP ${stow.status}: ${t.slice(0, 200)}`)
  }

  // Optional local sample STOW if path given via env
  const sample = process.env.AMS_STOW_SAMPLE
  if (sample) {
    const path = resolve(sample)
    const data = readFileSync(path)
    const b2 = `smoke-sample-${Date.now()}`
    const body2 = Buffer.concat([
      Buffer.from(`--${b2}\r\nContent-Type: application/dicom\r\nContent-Location: ${basename(path)}\r\n\r\n`),
      data,
      Buffer.from(`\r\n--${b2}--\r\n`),
    ])
    const r2 = await fetch(`${BASE}/studies`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; type="application/dicom"; boundary="${b2}"`,
        Accept: 'application/dicom+json',
      },
      body: body2,
    })
    if (!(r2.ok || r2.status === 409)) fail(`sample STOW ${r2.status}`)
    ok(`STOW sample ${basename(path)} → ${r2.status}`)
  }

  console.log('\nALL CHECKS PASSED')
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)))
