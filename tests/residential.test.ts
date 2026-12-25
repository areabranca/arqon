import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, exportIFC } from '../sdk/index.js'
import { compareSpaces } from '../tools/space-study.js'

const source = readFileSync('examples/schependomlaan.arq', 'utf8')
const { spaces } = JSON.parse(readFileSync('exchange/spaces.json', 'utf8')) as {
  spaces: Parameters<typeof compareSpaces>[1]
}
function study() {
  const result = compile(source)
  assert.ok(result.success)
  return result.model
}
test('Archicad study matches the pinned room schedule including duplicate source numbers', async () => {
  const model = study()
  const report = compareSpaces(model, spaces)
  assert.deepEqual(
    model.floors.map((f) => f.rooms.length),
    [32, 29, 20, 19],
  )
  assert.equal(report.matched, 100)
  assert.deepEqual(report.extra, [])
  assert.equal(report.net.toFixed(3), '965.667')
  assert.equal(report.actual.toFixed(3), '965.673')
  assert.equal(report.rows.filter((r) => r.name === '1.02').length, 2)
  const step = await exportIFC(model)
  assert.equal(step.match(/=IFCSPACE\(/g)?.length, 100)
  for (const r of report.rows) assert.ok(step.includes("'" + r.key + "'"))
})
test('Translation fails despite unchanged area, vertex order does not matter', () => {
  const model = study()
  const room = model.floors[0]!.rooms[0]!
  room.boundary.reverse()
  room.boundary.push(room.boundary.shift()!)
  assert.equal(compareSpaces(model, spaces).matched, 100)
  room.boundary.forEach((p) => (p[0] += 0.01))
  assert.deepEqual(compareSpaces(model, spaces).rows[0]!.issues, ['Outline'])
})
test('Missing, added and adjusted rooms and shifted floors are visible separately', () => {
  const model = study()
  model.floors[0]!.rooms[0]!.name = 'Extra'
  model.floors[1]!.height += 0.1
  model.floors[2]!.rooms[0]!.area += 0.02
  const report = compareSpaces(model, spaces)
  assert.deepEqual(report.extra, ['L0.Extra'])
  assert.equal(report.matched, 69)
  assert.deepEqual(report.rows[0]!.issues, ['Missing'])
  assert.ok(report.rows.some((r) => r.issues.includes('Area')))
  assert.throws(() => compareSpaces(model, [spaces[0]!, spaces[0]!]))
})
