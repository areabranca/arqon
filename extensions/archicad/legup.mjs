import { readFile, writeFile, lstat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createCompiler } from './runtime.js'
import { check } from './wall-plan.mjs'
const limit = 4194304
async function load(path) {
  const stat = await lstat(path)
  check(stat.isFile() && stat.size <= limit, 'Expected a local JSON file up to 4 MiB')
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)))
}
function field(row, path) {
  check(
    typeof path === 'string' && /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+){0,7}$/.test(path),
    'Invalid field mapping',
  )
  for (const key of path.split('.')) {
    check(
      row && typeof row === 'object' && !Array.isArray(row) && Object.hasOwn(row, key),
      'Missing mapped field ' + path,
    )
    row = row[key]
  }
  return row
}
function code(value) {
  if (Number.isSafeInteger(value) && value >= 0) value = String(value)
  check(
    typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value),
    'Invalid identifier',
  )
  return value
}
async function convert(input, map, expected) {
  const project = code(field(input, map.project)),
    latest = code(field(input, map.latest))
  check(project === expected, 'Wrong project')
  const rows = field(input, map.rows)
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= 100, 'Expected 1–100 revisions')
  const compile = await createCompiler(await readFile(new URL('./arqon.wasm', import.meta.url)))
  const seen = new Set()
  const revisions = rows.map((row) => {
    const id = code(field(row, map.revision)),
      source = field(row, map.source)
    check(!seen.has(id), 'Duplicate revision')
    seen.add(id)
    check(
      typeof source === 'string' && Buffer.from(source).toString() === source,
      'Expected UTF-8 source',
    )
    const sha256 = createHash('sha256').update(source).digest('hex')
    if (Object.hasOwn(map, 'checksum'))
      check(field(row, map.checksum) === sha256, 'Checksum mismatch at ' + id)
    check(compile(source).success, 'Compilation failed at ' + id)
    return { id, source, sha256 }
  })
  check(seen.has(latest), 'Missing latest revision')
  return { format: 'arqon.legup.v1', project, latest, revisions }
}
try {
  const [input, project, map, output, ...extra] = process.argv.slice(2)
  check(output && !extra.length, 'Use node legup.mjs EXPORT.json PROJECT MAP.json NEW.json')
  const result = await convert(await load(input), await load(map), project)
  const text = JSON.stringify(result, null, 2) + '\n'
  check(Buffer.byteLength(text) <= limit, 'Converted export exceeds 4 MiB')
  await writeFile(output, text, { flag: 'wx', mode: 0o600 })
  console.log(
    JSON.stringify({
      project,
      latest: result.latest,
      revisions: result.revisions.map((r) => r.id),
    }),
  )
} catch (e) {
  console.error(e instanceof SyntaxError ? 'Invalid JSON' : e.message)
  process.exitCode = 1
}
