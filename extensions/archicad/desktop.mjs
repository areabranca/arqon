import { createHash } from 'node:crypto'
import { writeFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual as same } from 'node:util'
import { inspectProject } from './project.mjs'
import { requestData } from './transport.mjs'
import { check, read } from './wall-plan.mjs'
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
function ids(values) {
  check(Array.isArray(values), 'Missing GUID list')
  const normalized = values.map((x) => {
    check(
      typeof x === 'string' &&
        /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x) &&
        /[1-9a-f]/i.test(x),
      'Invalid wall GUID',
    )
    return x.toLowerCase()
  })
  check(new Set(normalized).size === values.length, 'Duplicate wall GUID')
  return normalized.sort()
}
try {
  const [phase, ...args] = process.argv.slice(2)
  const out = args[5],
    port = Number(args[6])
  check(
    ['before', 'imported', 'undone'].includes(phase) &&
      args.length === 7 &&
      Number.isInteger(port) &&
      port >= 19723 &&
      port <= 19743,
    'Use desktop.mjs before|imported|undone EXPORT PROJECT REV PROFILE SEED DIR PORT',
  )
  const file = (name) => join(out, name + '.json')
  const load = (name) => JSON.parse(read(file(name)))
  const query = requestData.bind(null, port, AbortSignal.timeout(30000))
  const { version, buildNumber } = await query('API.GetProductInfo')
  check(
    version === 30 && Number.isSafeInteger(buildNumber) && buildNumber > 0,
    'Expected Archicad 30',
  )
  const { job, attributes, evidence } = await inspectProject(args, query, phase)
  check(same(load('walls'), job.walls), 'Wall plan differs from the selected revision')
  const present = evidence?.present
  check(
    Array.isArray(present) &&
      present.length === attributes.length &&
      present.every((x) => typeof x === 'boolean'),
    'Missing attribute evidence',
  )
  const walls = ids(evidence.walls)
  const binding = digest([job.token, realpathSync(out), port, buildNumber])
  const previous = (name) => {
    const report = load('desktop-' + name)
    check(
      report.format === 'arqon.desktop.v1' &&
        report.phase === name &&
        report.binding === binding &&
        Array.isArray(report.present) &&
        report.present.length === present.length &&
        report.present.every((x) => typeof x === 'boolean'),
      'Incompatible desktop report',
    )
    return report
  }
  const report = {
    format: 'arqon.desktop.v1',
    release: job.binding.release,
    binding,
    phase,
    buildNumber,
    observed: new Date().toISOString(),
    wallCount: walls.length,
    present,
    desktopAcceptance: 'pending',
  }
  if (phase !== 'before') {
    const before = previous('before')
    const receipt = load('walls-created')
    check(receipt.format === 'arqon.archicad.receipt.v1', 'Expected wall creation receipt')
    const expected = ids(receipt.walls.map((w) => w.guid))
    const plan = {
      ...receipt,
      format: job.walls.format,
      walls: receipt.walls.map(({ guid, ...wall }) => wall),
    }
    check(same(plan, job.walls), 'Receipt differs from pinned plan')
    report.receipt = digest(receipt)
    report.before = digest(before)
    report.newAttributes = present.filter((x, i) => x && !before.present[i]).length
    check(
      before.present.every((x, i) => !x || present[i]),
      'Existing attributes disappeared',
    )
    if (phase === 'imported') {
      check(same(expected, walls), 'Native GUIDs differ from wall receipt')
      check(present.every(Boolean), 'Missing imported attributes')
    } else {
      const imported = previous('imported')
      check(
        imported.before === report.before &&
          imported.receipt === report.receipt &&
          imported.wallCount === expected.length &&
          imported.present.every(Boolean),
        'Inconsistent import evidence',
      )
      report.imported = digest(imported)
      report.retainedAfterUndo = report.newAttributes
    }
  }
  check(phase === 'imported' || walls.length === 0, 'Expected no remaining walls')
  writeFileSync(file('desktop-' + phase), JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  })
  console.log(JSON.stringify(report))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
