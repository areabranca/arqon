#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { check, selection, classify, compile } from './shared.mjs'
import { wallSnapshot, readMapping, normalize, toArq, syncPlan } from './bridge.js'

const hash = (s) => createHash('sha256').update(s).digest('hex')
function read(path) {
  const stat = statSync(path)
  check(stat.isFile() && stat.size <= 4194304, 'Expected regular input up to 4 MiB')
  return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
}
function save(dir, files) {
  mkdirSync(dir)
  for (const [name, value] of Object.entries(files))
    writeFileSync(
      join(dir, name),
      typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
      { flag: 'wx' },
    )
}
function revision(snapshot, config, coverage) {
  check(
    snapshot.building === config.building && snapshot.unit === 'mm',
    'Different building or units',
  )
  const entries = snapshot.elements.map((e) => {
    const handle = e.externalId.split(':')[1]
    check(
      /^[A-F0-9]{1,16}$/.test(handle ?? '') &&
        e.externalId === config.documentId + ':' + handle &&
        e.id === 'H' + handle &&
        e.floor === config.floor &&
        e.elevation === config.elevationMm &&
        e.floorHeight === config.heightMm &&
        ['wall', 'room'].includes(e.kind) &&
        e.min[2] === config.elevationMm &&
        e.max[2] === config.elevationMm + (e.kind === 'room' ? 0 : config.heightMm),
      'Invalid handle mapping or floor settings',
    )
    return [e.externalId, e.externalId]
  })
  return {
    documentId: config.documentId,
    scopeId: config.floor,
    coverage,
    snapshot,
    identities: Object.fromEntries(entries),
  }
}
function project(source, config) {
  const model = compile(source),
    floor = model.floors[0],
    labels = readMapping(source)
  check(
    model.floors.length === 1 && floor.name === config.floor,
    'Use the mapped single-floor draft',
  )
  const elements = floor.walls.length ? wallSnapshot(model, config.floor, source).elements : []
  for (const r of floor.rooms) {
    const x = Math.round(1000 * r.x),
      y = Math.round(1000 * r.y),
      z = Math.round(1000 * floor.elevation)
    elements.push({
      kind: 'room',
      floor: floor.name,
      id: r.name,
      externalId: labels.get(floor.name + '.' + r.name)?.externalId,
      elevation: z,
      floorHeight: Math.round(floor.height * 1000),
      min: [x, y, z],
      max: [x + Math.round(r.width * 1000), y + Math.round(r.depth * 1000), z],
    })
  }
  const app = source.split(/\r?\n/)[1]?.split(' ').at(-1)
  check(['ZWCAD', 'Arqon'].includes(app), 'Missing Bridge header')
  const snapshot = normalize({
    version: 1,
    application: app,
    unit: 'mm',
    building: model.building,
    elements,
  })
  // Refuse to regenerate a richer source through the narrow rectangular adapter.
  const canonical = (s) => s.trim().replace(/\s+/g, ' ')
  check(
    canonical(toArq(snapshot).source) === canonical(source),
    'Use a generated Bridge draft. Preserve IDs, order and mm syntax. Extra content cannot be synchronized.',
  )
  return revision({ ...snapshot, application: 'Arqon' }, config, 'complete')
}
function incoming(text, config) {
  if (text.trimStart().startsWith('{')) {
    const r = JSON.parse(text)
    check(
      r.documentId === config.documentId &&
        r.scopeId === config.floor &&
        r.coverage === 'selection' &&
        r.snapshot.application === 'ZWCAD' &&
        Object.keys(r).every((k) => ['documentId', 'scopeId', 'snapshot', 'coverage'].includes(k)),
      'Expected zwcad_sync_revision from this document',
    )
    return r.snapshot
  }
  return classify(selection(text).rows, config).snapshot
}
async function run() {
  const [cmd, ...args] = process.argv.slice(2)
  if (cmd === 'start' && args.length === 3) {
    const [settings, file, out] = args,
      config = JSON.parse(read(settings))
    const { snapshot, source } = classify(selection(read(file)).rows, config)
    const base = revision(snapshot, config, 'complete')
    project(source, config)
    save(out, { 'baseline.json': { version: 1, config, base }, 'local.arq': source })
    return
  }
  check(
    (cmd === 'review' && [4, 5].includes(args.length)) || (cmd === 'accept' && args.length === 5),
    'Use start SETTINGS AQS NEW_DIR | review BASE LOCAL INPUT NEW_DIR [CHOICES] | accept BASE LOCAL INPUT NEW_DIR REVIEW',
  )
  const [baseline, arq, file, out, extra] = args
  const raw = [baseline, arq, file].map(read)
  const { version, config, base } = JSON.parse(raw[0])
  check(version === 1 && base.snapshot.application === 'ZWCAD', 'Invalid baseline')
  const original = revision(base.snapshot, config, 'complete')
  check(JSON.stringify(base) === JSON.stringify(original), 'Unexpected baseline metadata')
  const local = project(raw[1], config),
    cad = incoming(raw[2], config)
  const ids = new Set(cad.elements.map((e) => e.externalId))
  const known = new Set(base.snapshot.elements.map((e) => e.externalId))
  check(
    local.snapshot.elements.every((e) => known.has(e.externalId) || ids.has(e.externalId)),
    'Cannot invent native handles. Add the rectangle in ZWCAD first.',
  )
  const complete = [...base.snapshot.elements, ...local.snapshot.elements].every((e) =>
    ids.has(e.externalId),
  )
  const request = {
    base,
    local,
    incoming: revision(cad, config, complete ? 'complete' : 'selection'),
  }
  const input = extra ? JSON.parse(read(extra)) : undefined
  const choices = cmd === 'accept' ? input.choices : input
  const report = await syncPlan(request, choices)
  const fingerprint = hash(
    JSON.stringify([raw, choices ?? { revision: report.revision, decisions: [] }, report]),
  )
  const meta = {
    fingerprint,
    choices: choices ?? { revision: report.revision, decisions: [] },
    report,
  }
  if (cmd === 'review') {
    const files = { 'request.json': request, 'review.json': meta }
    if (report.preview) {
      const { source } = toArq(report.preview)
      compile(source)
      files['preview.arq'] = source
    }
    save(out, files)
    console.log(
      JSON.stringify({
        revision: report.revision,
        issues: report.issues,
        partial: report.partial,
        converged: report.converged,
      }),
    )
    return
  }
  check(
    input.fingerprint === fingerprint && JSON.stringify(input.report) === JSON.stringify(report),
    'Stale or changed review. Review again.',
  )
  check(report.preview && !report.issues.length, 'Resolve all conflicts first')
  const { source } = toArq(report.preview)
  project(source, config)
  const files = {
    'candidate.arq': source,
    'changes.json': report.rows.filter(
      (r) => r.incomingAction !== 'none' || r.localAction !== 'none',
    ),
    'receipt.json': { fingerprint, revision: report.revision, converged: report.converged },
  }
  // Only original AQS inputs contain the layer evidence needed for a guarded native update.
  if (!raw[2].trimStart().startsWith('{')) {
    const pinned = new Map(selection(raw[2]).rows.map((row) => [row.handle, row]))
    for (const row of report.rows) {
      if (row.incomingAction !== 'update') continue
      const handle = row.externalId.split(':')[1],
        { layer } = pinned.get(handle).entity
      const a = row.incoming,
        b = row.proposed
      check(
        a.kind === b.kind && a.min[2] === b.min[2] && a.max[2] === b.max[2],
        '2D delta cannot change height or classification',
      )
      const bounds = (e) => [...e.min.slice(0, 2), ...e.max.slice(0, 2)]
      files['update-' + handle + '.aqd'] = [
        'ARQON-DELTA-1',
        config.documentId,
        handle,
        pinned.get(handle).role,
        layer,
        ...bounds(a),
        ...bounds(b),
        '',
      ].join('\r\n')
    }
  }
  if (report.converged) files['baseline.json'] = { version: 1, config, base: request.incoming }
  check(
    [baseline, arq, file].every((p, i) => read(p) === raw[i]),
    'Inputs changed. Review again.',
  )
  save(out, files)
}
run().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
