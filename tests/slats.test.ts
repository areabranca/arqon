import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { billOfQuantities, compile, exportIFC, project } from '../sdk/index.js'
import { slatPieces } from '../sdk/slats.js'
import { indexProject } from '../studio/navigation.js'

function model(s: string) {
  const r = compile(s)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const house = (body: string) =>
  `building T {
  material Oak { price 18 EUR/m }
  material Sheet { price 40 EUR/m2 }
  material Block { price 900 EUR/m3 }
  floor Ground {
    height 2.7 m
    room A { at (0 m, 0 m) size (6 m, 4 m) }
    ${body}
  }
}`
function code(body: string) {
  const r = compile(house(body))
  assert.ok(!r.success, 'Expected a diagnostic for ' + body)
  return r.diagnostics[0]!.code
}
const screen = (body: string) => model(house(body)).floors[0]!.slats![0]!
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)

test('a slat screen places a whole rhythm of pieces', () => {
  const s = screen(
    'slats P { at (2.325 m, 275 mm) size (150 mm, 3650 mm) along y slat 50 mm gap 100 mm }',
  )
  assert.deepEqual(
    [s.count, s.alongX, s.run, s.across, s.height, s.base, s.length],
    [25, false, 3.65, 0.15, 2.7, 0, 67.5],
  )
  const pieces = slatPieces(s)
  assert.equal(pieces.length, 25)
  assert.deepEqual(pieces[0], { x: 2.325, y: 0.275, width: 0.15, depth: 0.05 })
  close(pieces[24]!.y + pieces[24]!.depth, 0.275 + 3.65)
  const along = screen('slats P { at (0 m, 0 m) size (1960 mm, 80 mm) slat 40 mm gap 40 mm }')
  assert.deepEqual([along.alongX, along.count, along.across], [true, 25, 0.08])
})
test('height defaults to the ceiling and a raised screen keeps its base', () => {
  const full = screen('slats P { at (0 m, 0 m) size (150 mm, 1.15 m) slat 50 mm gap 50 mm }')
  assert.deepEqual([full.count, full.height, full.base], [12, 2.7, 0])
  const raised = screen(
    'slats P { at (0 m, 0 m) size (150 mm, 1.15 m) slat 50 mm gap 50 mm base 400 mm height 1.8 m }',
  )
  assert.deepEqual([raised.base, raised.height, raised.length], [0.4, 1.8, 21.6])
})
test('invalid slat screens are rejected', () => {
  assert.equal(code('slats P { at (0 m, 0 m) size (0 mm, 1 m) slat 50 mm gap 50 mm }'), 'U001')
  assert.equal(
    code('slats P { at (0 m, 0 m) size (1 m, 1 m) slat 50 mm gap 50 mm }'),
    'U001',
  )
  assert.equal(
    code('slats P { at (0 m, 0 m) size (150 mm, 1 m) along z slat 50 mm gap 50 mm }'),
    'U001',
  )
  assert.equal(
    code('slats P { at (0 m, 0 m) size (150 mm, 40 mm) along y slat 50 mm gap 50 mm }'),
    'U002',
  )
  assert.equal(code('slats P { at (0 m, 0 m) size (150 mm, 1.2 m) slat 50 mm gap 50 mm }'), 'U002')
  assert.equal(code('slats P { at (0 m, 0 m) size (150 mm, 1.15 m) slat 0 mm gap 50 mm }'), 'U002')
  assert.equal(
    code('slats P { at (0 m, 0 m) size (150 mm, 1.15 m) slat 50 mm gap 50 mm height 2.8 m }'),
    'U003',
  )
  assert.equal(
    code(
      'slats P { at (0 m, 0 m) size (150 mm, 25.65 m) slat 50 mm gap 50 mm }',
    ),
    'U004',
  )
  assert.equal(code('slats A { at (0 m, 0 m) size (150 mm, 1.15 m) slat 50 mm gap 50 mm }'), 'C001')
})
test('the bill counts slats and measures the profile in the unit of its price', () => {
  const profile = (material: string) =>
    billOfQuantities(
      model(
        house(
          `slats P { at (0 m, 0 m) size (150 mm, 3650 mm) slat 50 mm gap 100 mm height 2 m material ${material} }`,
        ),
      ),
    ).find((r) => r.item === 'slat_profile')!
  assert.deepEqual(
    [profile('Oak').unit, profile('Oak').quantity, profile('Oak').costEUR],
    ['m', 50, 900],
  )
  assert.deepEqual(
    [profile('Sheet').unit, profile('Sheet').quantity, profile('Sheet').costEUR],
    ['m2', 7.5, 300],
  )
  assert.deepEqual(
    [profile('Block').unit, profile('Block').quantity, profile('Block').costEUR],
    ['m3', 0.375, 337.5],
  )
  const bill = billOfQuantities(
    model(house('slats P { at (0 m, 0 m) size (150 mm, 3650 mm) slat 50 mm gap 100 mm }')),
  )
  const count = (item: string) =>
    bill.filter((r) => r.item === item).reduce((n, r) => n + r.quantity, 0)
  assert.deepEqual([count('slat_screen'), count('slat')], [1, 25])
})
test('IFC writes one member for each screen', async () => {
  const data = await exportIFC(model(readFileSync('examples/slats.arq', 'utf8')))
  const count = (type: string) => data.split(type).length - 1
  assert.equal(count('=IFCMEMBER('), 2)
  assert.equal(count("'SLATS'"), 2)
  assert.doesNotMatch(data, /undefined|NaN/)
})
test('queries and Studio facts expose slats', () => {
  const source = readFileSync('examples/slats.arq', 'utf8')
  assert.equal(project(source).query('slats').length, 2)
  const entry = indexProject(source, model(source)).entries.find(
    (e) => e.key === 'Ground.Partition',
  )!
  assert.deepEqual([entry.source?.kind, entry.facts.Count], ['slats', '25'])
})
