import { createHash } from 'node:crypto'
import { writeFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual as same } from 'node:util'
import { inspectProject } from './project.mjs'
import { requestData } from './transport.mjs'
import { check, read } from './wall-plan.mjs'
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
// Compare by GUID, retaining the directed axis and first-to-last layer order.
function reconcile(receipt, geometry, floor) {
  const rows = geometry?.rows
  check(
    Array.isArray(rows) &&
      rows.length === receipt.walls.length &&
      rows.length <= 512 &&
      geometry.stacks,
    'Missing native geometry or pilot limit exceeded',
  )
  const index = new Map(rows.map((row) => [row.guid.toLowerCase(), row]))
  const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) <= 1e-6
  const pair = (a, b) => Array.isArray(a) && a.length === 2 && a.every((v, i) => close(v, b[i]))
  const issues = []
  let layers = 0
  receipt.walls.forEach((w, i) => {
    const r = index.get(w.guid.toLowerCase())
    check(r, 'Missing geometry for wall ' + (i + 1))
    const diff = (ok, field) => {
      if (!ok) issues.push(i + 1 + '.' + field)
    }
    diff(r.standard === true, 'orientation/profile')
    diff(r.floor === floor, 'storey')
    for (const field of ['from', 'to']) diff(pair(r[field], w[field]), field)
    for (const field of ['base', 'height', 'thickness']) diff(close(r[field], w[field]), field)
    const which = receipt.assemblies.findIndex((a) => a.id === w.assembly)
    const spec = receipt.assemblies[which],
      key = receipt.materials.length + which
    diff(r.assembly === key, 'assembly')
    const stack = geometry.stacks[key]
    diff(Array.isArray(stack) && stack.length === spec.layers.length, 'layers')
    spec.layers.forEach((layer, j) => {
      const item = stack?.[j]
      const label = 'layer' + (j + 1) + '.'
      diff(
        item?.material === receipt.materials.findIndex((m) => m.id === layer.material),
        label + 'material',
      )
      diff(close(item?.mm, layer.mm), label + 'thickness')
      diff(item?.core === (j + 1 === spec.core), label + 'core')
      layers++
    })
  })
  check(
    !issues.length,
    'Reconciliation failed (receipt row.field): ' +
      issues.slice(0, 20).join(', ') +
      ' (' +
      issues.length +
      ')',
  )
  return { walls: rows.length, layers, unit: 'mm', tolerance: 1e-6 }
}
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
      report.reconciliation = reconcile(receipt, evidence.geometry, job.binding.floorIndex)
    } else {
      const imported = previous('imported')
      check(
        imported.before === report.before &&
          imported.receipt === report.receipt &&
          imported.wallCount === expected.length &&
          imported.reconciliation?.walls === expected.length &&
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
