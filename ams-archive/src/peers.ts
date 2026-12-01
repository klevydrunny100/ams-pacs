import fs from 'node:fs'
import path from 'node:path'
import { dataDir } from './db.js'

export type DicomPeer = {
  AET: string
  Host: string
  Port: number
}

function peersPath() {
  return path.join(dataDir(), 'peers.json')
}

export function listPeers(): DicomPeer[] {
  const p = peersPath()
  if (!fs.existsSync(p)) return []
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf8')) as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .map((x) => ({
        AET: String((x as DicomPeer).AET || '').trim(),
        Host: String((x as DicomPeer).Host || '').trim(),
        Port: Number((x as DicomPeer).Port || 0),
      }))
      .filter((x) => x.AET && x.Host && x.Port > 0)
  } catch {
    return []
  }
}

export function savePeers(peers: DicomPeer[]) {
  const cleaned = peers
    .map((x) => ({
      AET: String(x.AET || '').trim(),
      Host: String(x.Host || '').trim(),
      Port: Number(x.Port || 0),
    }))
    .filter((x) => x.AET && x.Host && x.Port > 0)
  fs.mkdirSync(dataDir(), { recursive: true })
  fs.writeFileSync(peersPath(), JSON.stringify(cleaned, null, 2))
  return cleaned
}

export function findPeer(aet: string) {
  const key = aet.trim().toUpperCase()
  return listPeers().find((p) => p.AET.toUpperCase() === key) || null
}
