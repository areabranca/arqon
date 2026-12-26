#!/usr/bin/env node
import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import { compile } from './index.js'
import { checkReadiness, readinessHTML, type Originals } from './readiness.js'
async function load(path: string, max: number) {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > max) throw Error('Invalid input file or size.')
    const bytes = await file.readFile()
    if (bytes.length > max) throw Error('Input exceeds size limit.')
    return bytes
  } finally {
    await file.close()
  }
}
async function main() {
  const [project, ...args] = process.argv.slice(2)
  if (!project?.endsWith('.arq'))
    throw Error(
      'Usage: arqon-readiness project.arq [--boundary file] [--controls file] [--zones file] [--assessment file] [--html]',
    )
  const files: Originals = {}
  const seen = new Set<string>()
  let assessment: unknown
  while (args.length) {
    const flag = args.shift()!
    if (seen.has(flag)) throw Error('Duplicate argument.')
    seen.add(flag)
    if (flag === '--html') continue
    const key = flag.slice(2),
      path = args.shift()
    if (
      !flag.startsWith('--') ||
      !path ||
      path.startsWith('--') ||
      !(key === 'boundary' || key === 'controls' || key === 'zones' || key === 'assessment')
    )
      throw Error('Invalid evidence argument.')
    const bytes = await load(path, 1048576)
    if (key === 'assessment') assessment = JSON.parse(bytes.toString('utf8'))
    else files[key] = { name: basename(path), bytes }
  }
  const report = await checkReadiness((await load(project, 262144)).toString('utf8'), compile, {
    files,
    assessment,
  })
  console.log(seen.has('--html') ? readinessHTML(report) : JSON.stringify(report, null, 2))
  process.exitCode = report.status === 'record-complete' ? 0 : 2
}
main().catch((e) => {
  console.error(e instanceof SyntaxError ? 'Invalid JSON input.' : String(e))
  process.exitCode = 1
})
