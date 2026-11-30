import { readFileSync, readdirSync } from 'fs'
import { fileURLToPath } from 'url'
import { register } from 'node:module'
import { pathToFileURL } from 'url'

async function main() {
  const { loadDicomFiles } = await import('../src/lib/dicomLoader.ts')
  const { canOpenMpr, resolveMprSeries } = await import('../src/lib/mpr.ts')

  const dirPath = fileURLToPath(new URL('../public/samples/ct-mpr-demo/', import.meta.url))
  const files = readdirSync(dirPath)
    .filter((f) => f.endsWith('.dcm'))
    .map((name) => new File([readFileSync(`${dirPath}/${name}`)], name, { type: 'application/dicom' }))

  const { studies, errors } = await loadDicomFiles(files)
  console.log(JSON.stringify({
    errors: errors.length,
    studies: studies.map((st) => ({
      patient: st.patientName,
      source: st.source,
      series: st.series.map((s) => ({ frames: s.frames.length, desc: s.seriesDescription })),
      canOpen: canOpenMpr(st, st.series[0]),
      resolved: resolveMprSeries(st, st.series[0])?.frames.length,
    })),
  }, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
