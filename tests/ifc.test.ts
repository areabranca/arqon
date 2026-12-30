import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Arqon, compile, exportIFC } from '../sdk/index.js'

const studios = readFileSync('examples/components.arq', 'utf8')
function model(source: string) {
  const r = compile(source)
  assert.ok(r.success)
  return r.model
}
const timestamp = new Date('2026-12-24T00:00:00Z')
const step = await exportIFC(model(studios), { timestamp })
function rows(data: string, kind: string) {
  return data.split('\n').filter((l) => l.includes('=IFC' + kind + '('))
}
test('IFC4 spatial tree and dimension units are explicit', () => {
  assert.match(step, /FILE_SCHEMA\(\('IFC4'\)\)/)
  assert.match(step, /\.LENGTHUNIT\.,\$,\.METRE\./)
  for (const kind of ['PROJECT', 'SITE', 'BUILDING', 'BUILDINGSTOREY'])
    assert.equal(rows(step, kind).length, 1)
  assert.equal(rows(step, 'SPACE').length, 2)
  assert.equal(rows(step, 'WALL').length, 8)
  assert.equal(rows(step, 'SLAB').length, 4)
  assert.equal(rows(step, 'SLAB').filter((l) => l.includes('.ROOF.')).length, 2)
  assert.equal(rows(step, 'RELASSOCIATESMATERIAL').length, 8)
  assert.match(step, /IFCAREAMEASURE\(17\.5\)/)
})
test('IFC windows and doors fill openings owned by walls', () => {
  const refs = new Map(step.split('\n').map((l) => [l.split('=')[0], l]))
  const pairs = (kind: string) => rows(step, kind).map((l) => l.match(/#\d+/g)!.slice(-2))
  const holes = new Map(pairs('RELVOIDSELEMENT').map(([host, hole]) => [hole, host]))
  assert.equal(holes.size, 4)
  const fills = pairs('RELFILLSELEMENT')
  assert.equal(fills.length, 4)
  for (const [hole, fill] of fills) {
    assert.match(refs.get(hole)!, /=IFCOPENINGELEMENT/)
    assert.match(refs.get(holes.get(hole))!, /=IFCWALL/)
    assert.match(refs.get(fill)!, /=IFC(WINDOW|DOOR)/)
  }
})
test('stable GlobalIds survive width changes, explicit project namespaces isolate duplicates', async () => {
  const id = (s: string) =>
    rows(s, 'WINDOW')
      .find((l) => l.includes('Ground.East_View'))!
      .split("'")[1]
  assert.equal(step, await Arqon.exportIFC(model(studios), { timestamp }))
  const revised = await exportIFC(model(studios.replace('width 5 m', 'width 6 m')))
  assert.equal(id(step), id(revised))
  assert.match(revised, /1\.6,4\.8,\.WINDOW\./)
  assert.notEqual(id(step), id(await exportIFC(model(studios), { projectId: 'second-site' })))
})
for (const name of ['house', 'materials', 'courtyard', 'quinta', 'components']) {
  test('IFC references, GUIDs and counts · ' + name, async () => {
    const m = model(readFileSync('examples/' + name + '.arq', 'utf8'))
    const data = await exportIFC(m)
    const records = new Set(Array.from(data.matchAll(/^(#\d+)=/gm), (match) => match[1]))
    for (const [id] of data.matchAll(/#\d+/g)) assert.ok(records.has(id))
    const ids = Array.from(
      data.matchAll(/=IFC(?!PROPERTYSINGLEVALUE|MATERIAL\()\w+\('([^']+)',\$,/g),
      (match) => match[1]!,
    )
    assert.ok(ids.length > 20)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) assert.match(id, /^[0-3][a-zA-Z0-9_$]{21}$/)
    assert.equal(rows(data, 'BUILDINGSTOREY').length, m.floors.length)
    assert.equal(rows(data, 'SPACE').length, m.floors.flatMap((f) => f.rooms).length)
    assert.equal(rows(data, 'STAIRFLIGHT').length, m.floors.filter((f) => f.stair).length)
    assert.equal(
      rows(data, 'OPENINGELEMENT').length,
      rows(data, 'RELFILLSELEMENT').length + rows(data, 'STAIRFLIGHT').length,
    )
    if (name === 'materials') assert.match(data, /\.ELEMENT\.,-3\.05\)/)
  })
}
test('CLI rejects invalid source and refuses to overwrite an existing export', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-ifc-'))
  try {
    const input = join(dir, 'in.arq'),
      output = join(dir, 'out.ifc')
    const run = () => spawnSync(process.execPath, ['dist/sdk/ifc-cli.js', input, output])
    writeFileSync(input, 'bad')
    assert.equal(run().status, 1)
    assert.ok(!existsSync(output))
    writeFileSync(input, studios)
    assert.equal(run().status, 0)
    const original = readFileSync(output, 'utf8')
    assert.equal(run().status, 1)
    assert.equal(readFileSync(output, 'utf8'), original)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

import { exchangeRows, detailSheet, detailDXF, sectionOf } from '../sdk/exchange.js'
const returnsSource = readFileSync('examples/returns.arq', 'utf8')
test('IFC insulation follows project and target rather than annotation order', async () => {
  const m = model(returnsSource)
  const rows = await exchangeRows(m)
  const step = await exportIFC(m)
  assert.equal(rows.length, 9)
  assert.equal(step.match(/=IFCCOVERING\(.*\.INSULATION\./g)?.length, 9)
  for (const r of rows) assert.ok(step.includes("IFCCOVERING('" + r.guid + "'"))
  const lines = returnsSource.split('\n'),
    reversed = model(
      [
        ...lines.filter((s) => !s.startsWith('// @return')),
        ...lines.filter((s) => s.startsWith('// @return')).reverse(),
      ].join('\n'),
    )
  assert.deepEqual(
    new Set((await exchangeRows(reversed)).map((r) => r.guid)),
    new Set(rows.map((r) => r.guid)),
  )
  assert.equal((await exportIFC(m, { projectId: 'other' })).includes(rows[0]!.guid), false)
})
test('paired corner uses world mm coordinates and two print scales', async () => {
  const rows = (await exchangeRows(model(returnsSource))).slice(0, 2)
  assert.deepEqual(sectionOf(rows[0]!), { axis: 'XY', x: -135, y: -135, w: 135, h: 80 })
  assert.equal(detailDXF(rows).match(/LWPOLYLINE/g)?.length, 2)
  for (const scale of [5, 10] as const)
    assert.ok(detailSheet(rows, scale).includes('width="' + 135 / scale + '"'))
})

import { assemblySheet, sectionBuilder, sectionDXF } from '../sdk/sections.js'
import { insulation, thermal } from '../sdk/thermal.js'
import { facade } from '../sdk/facade.js'
function drawing(text: string, target: string) {
  const m = model(text),
    report = thermal(m, insulation(text))
  return sectionBuilder(m, report)(report.findings.find((q) => q.id === target)!)!
}
test('assembly cuts use the host axes and resolve opening, sill and threshold geometry', () => {
  const jamb = drawing(returnsSource, 'Ground/Front/Garden/jamb-start')
  assert.equal(jamb.axis, 'XY')
  assert.deepEqual(jamb.origin, [2500, 0, 1550])
  assert.deepEqual(
    jamb.bands.map((b) => b.mm),
    [15, 80, 190, 15],
  )
  assert.deepEqual(jamb.frame, [50, 85])
  assert.equal(jamb.profiles.find((p) => p.role === 'RETURN')?.w, 20)
  assert.equal(drawing(returnsSource, 'Ground/Front/Garden/sill').trim, 30)
  assert.equal(drawing(returnsSource, 'Ground/Front/Entry/threshold').overlaps[0]?.h, 15)
  const east = drawing(returnsSource, 'Ground/Side/East/sill')
  assert.equal(east.axis, 'XZ')
  assert.equal(east.profiles.find((p) => p.role === 'RETURN')?.h, 20)
  assert.equal(sectionDXF(east).match(/LWPOLYLINE/g)?.length, east.profiles.length)
  for (const scale of [5, 10] as const)
    assert.ok(assemblySheet(jamb, scale).includes('width="' + 450 / scale + '"'))
})
test('plate scan includes adjacent storeys, returns and roof thickness', () => {
  const floor = drawing(returnsSource, 'Upper/Studio.south:1/base/slab')
  assert.equal(floor.profiles.find((p) => p.role === 'SLAB')?.h, 250)
  assert.equal(floor.profiles.find((p) => p.role === 'RETURN')?.h, 250)
  assert.ok(floor.profiles.some((p) => p.role === 'INS' && p.y === -475))
  const roof = drawing(returnsSource, 'Upper/Studio.south:1/top/roof')
  assert.equal(roof.profiles.find((p) => p.role === 'ROOF')?.h, 220)
  assert.equal(roof.waterproofing.length, 0)
})
test('catalogue systems cut actual study components and named membranes retain thickness', () => {
  for (const [kind, label] of [
    ['lsf', 'Perfil C'],
    ['icf', 'Núcleo ICF'],
    ['masonry', 'Bloco cerâmico'],
  ] as const) {
    const d = drawing(facade(returnsSource, kind), 'Ground/Front/Garden/jamb-start')
    assert.ok(d.labels.includes(label))
  }
  const s = returnsSource
    .replace('material Lime', 'material EPDM { color "#112233" }\n material Lime')
    .replace('Lime 15 mm Cork', 'Lime 13 mm EPDM 2 mm Cork')
  const d = drawing(s, 'Ground/Front/Garden/head')
  assert.equal(d.profiles.find((p) => p.role === 'MEMBRANE')?.w, 2)
})
