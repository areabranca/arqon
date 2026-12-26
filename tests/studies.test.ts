import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  compileProject,
  assembleProject,
  compile,
  columnStress,
  readStudy,
  writeStudy,
  solarStudy,
  defaultStudy,
} from '../sdk/index.js'
const files = Object.fromEntries(
  readdirSync('examples/team').map((n) => [n, readFileSync('examples/team/' + n, 'utf8')]),
)
const team = { entry: 'Main.arq', files }
const combined = compileProject(team)

test('team imports assemble reusable instances, columns and services', () => {
  assert.ok(combined.result.success)
  assert.equal(combined.dependencies.length, 4)
  const floor = combined.result.model.floors[0]!
  assert.deepEqual(
    floor.rooms.map((r) => r.name),
    ['Design', 'Review'],
  )
  assert.equal(floor.members?.filter((m) => m.kind === 'duct').length, 1)
  assert.equal(floor.members?.filter((m) => m.kind === 'column').length, 4)
  assert.ok(!/^\s*import\b/m.test(combined.source))
  assert.equal(readStudy(combined.source).responsible.Structure, 'Rui (demo)')
})
test('nested sibling imports map diagnostics back to the original lines', () => {
  const p = compileProject({
    entry: 'main.arq',
    files: {
      'main.arq': 'building A {\nimport "./floor.arq"\n}',
      'floor.arq': 'floor F { height 3 m\nimport "rooms.arq"\n}',
      'rooms.arq': '// note\nroom X { at (0 m,0 m) size (0 m,4 m) }',
    },
  })
  assert.equal(p.result.success, false)
  assert.deepEqual(p.diagnostics[0]!.location, { file: 'rooms.arq', line: 2 })
})
test('imports block traversal, cycles, unknowns, invalid syntax and excessive expansion', () => {
  for (const part of ['../private.arq', 'https://x.arq', 'unknown.arq', 'x.arq', 'C:\\file.arq']) {
    assert.throws(() =>
      assembleProject({ entry: 'x.arq', files: { 'x.arq': 'import "' + part + '"' } }),
    )
  }
  assert.throws(() => assembleProject({ entry: 'x.arq', files: { 'x.arq': 'import A' } }))
  assert.throws(() =>
    assembleProject({
      entry: 'x.arq',
      files: { 'x.arq': 'import "y.arq"\nimport "y.arq"', 'y.arq': ' '.repeat(140000) },
    }),
  )
})
test('study settings round trip once without changing compiled geometry', () => {
  const s = readStudy(combined.source)
  const next = writeStudy(combined.source, {
    ...s,
    responsible: { 'Ground.Design': 'Luísa', Lighting: 'Team B' },
  })
  assert.equal(readStudy(next).responsible['Ground.Design'], 'Luísa')
  assert.deepEqual(compile(next), combined.result)
  assert.equal(writeStudy(next, readStudy(next)), next)
  assert.throws(() => readStudy(next + '\n// @study {}'))
  assert.throws(() => writeStudy(next, { ...s, latitude: 91 }))
})
test('column stress uses kN and gross m², preserving missing and zero forces', () => {
  assert.ok(combined.result.success)
  const model = combined.result.model
  const rows = columnStress(model, { 'Ground.C1': 180, 'Ground.C2': 0, 'Ground.C3': 480 })
  assert.equal(rows[0]?.stressMPa, 2)
  assert.equal(rows[1]?.stressMPa, 0)
  assert.ok(Math.abs(rows[2]!.stressMPa! - 3) < 1e-8)
  assert.equal(rows[3]?.stressMPa, null)
  assert.throws(() => columnStress(model, { 'Ground.C1': -1 }))
  assert.throws(() => columnStress(model, { 'Ground.C1': Infinity }))
})
test('Lisbon summer and winter solstices use civil time with seasonal UTC offsets', () => {
  const a = solarStudy({ ...defaultStudy(), date: '2026-06-21' })
  const b = solarStudy({ ...defaultStudy(), date: '2026-12-21' })
  assert.equal(a.utc, '2026-06-21T12:00:00.000Z')
  assert.equal(b.utc, '2026-12-21T13:00:00.000Z')
  assert.ok(
    Math.abs(a.sunrise! - 362) < 5 &&
      Math.abs(a.sunset! - 1269) < 5 &&
      Math.abs(a.elevation - 71) < 1,
  )
  assert.ok(
    Math.abs(b.sunrise! - 475) < 5 &&
      Math.abs(b.sunset! - 1029) < 5 &&
      Math.abs(b.elevation - 25) < 1,
  )
  assert.ok(Math.abs(a.direction[0] ** 2 + a.direction[1] ** 2 + a.direction[2] ** 2 - 1) < 1e-8)
})
test('north rotates the world direction without changing solar altitude or times', () => {
  const s = {
    ...defaultStudy(),
    date: '2026-03-20',
    zone: 'UTC',
    latitude: 0,
    longitude: 0,
    minute: 480,
  }
  const a = solarStudy(s),
    b = solarStudy({ ...s, north: 90 })
  assert.ok(a.direction[0] > 0.8)
  assert.ok(Math.abs(a.direction[0] - b.direction[2]) < 1e-8)
  assert.equal(a.sunrise, b.sunrise)
  assert.equal(a.elevation, b.elevation)
  assert.ok(solarStudy({ ...s, minute: 0 }).elevation < 0)
})
test('polar day and night, skipped or repeated clocks and invalid dates', () => {
  const s = defaultStudy()
  assert.equal(solarStudy({ ...s, date: '2026-06-21', latitude: 80 }).polarDay, true)
  const night = solarStudy({ ...s, date: '2026-12-21', latitude: 80 })
  assert.equal(night.sunrise, null)
  assert.equal(night.sunset, null)
  assert.equal(night.polarDay, false)
  assert.throws(() => solarStudy({ ...s, date: '2026-02-29' }))
  assert.throws(() => solarStudy({ ...s, date: '2026-03-29', minute: 90 }))
  assert.equal(solarStudy({ ...s, date: '2026-10-25', minute: 90 }).utc, '2026-10-25T00:30:00.000Z')
})

import {
  checkDimension,
  validateDimensions,
  type DimensionAnnotation,
  type Anchor,
} from '../sdk/index.js'
const end: Anchor = {
  key: 'Ground.North',
  geometry: 'BoxGeometry',
  part: 0,
  parts: 1,
  vertices: 24,
  indices: [1, 1, 1],
  weights: [1, 0, 0],
  snap: 'vertex',
}
const dim: DimensionAnnotation = {
  from: end,
  to: { ...end, indices: [2, 2, 2] },
  axis: '3D',
  rule: 'equal',
  targetMm: 5000,
  toleranceMm: 5,
  label: 'Beam $&',
}
test('annotations round trip in one study without touching geometry', () => {
  const source = writeStudy(combined.source, { ...readStudy(combined.source), dimensions: [dim] })
  assert.deepEqual(readStudy(source).dimensions, [dim])
  assert.deepEqual(compile(source), combined.result)
  assert.equal(writeStudy(source, readStudy(source)), source)
})
test('3D and projected distances use absolute whole millimetres', () => {
  for (const [axis, mm] of [
    ['3D', 5000],
    ['X', 3000],
    ['Y', 0],
    ['Z', 4000],
  ] as const)
    assert.deepEqual(checkDimension({ ...dim, axis, rule: 'none' }, [3, 1, 0], [0, 1, 4]), {
      mm,
      pass: null,
    })
  assert.throws(() => checkDimension(dim, [NaN, 0, 0], [0, 0, 0]))
})
test('dimensional checks include both tolerance boundaries', () => {
  for (const rule of ['min', 'max', 'equal'] as const) {
    const ok = (x: number) => checkDimension({ ...dim, rule }, [0, 0, 0], [x, 0, 0]).pass
    assert.equal(ok(4.995), true)
    assert.equal(ok(5.005), true)
    assert.equal(ok(4.994), rule === 'max')
    assert.equal(ok(5.006), rule === 'min')
  }
})
test('reject invalid measurement references and invalid constraints', () => {
  for (const patch of [
    { from: { ...end, indices: [24, 0, 0] } },
    { from: { ...end, weights: [0, 0, 0] } },
    { from: { ...end, parts: 0 } },
    { toleranceMm: -1 },
    { targetMm: 1.5 },
    { axis: 'A' },
    { rule: 'other' },
    { label: 'a'.repeat(81) },
  ])
    assert.throws(
      () => readStudy('// @study ' + JSON.stringify({ dimensions: [{ ...dim, ...patch }] })),
      /Invalid dimensions/,
    )
  assert.throws(() => validateDimensions(Array(101).fill(dim)))
})
