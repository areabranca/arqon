import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  Arqon,
  project,
  ProjectError,
  meters,
  centimeters,
  millimeters,
  multiply,
  squareMeters,
  cubicMeters,
} from '../sdk/index.js'

const courtyard = Arqon.project(readFileSync('examples/courtyard.arq', 'utf8'))
const quinta = project(readFileSync('examples/materials.arq', 'utf8'))

test('project uses qualified IDs and keeps the compiled snapshot isolated', () => {
  assert.equal(courtyard.validate().success, true)
  const living = courtyard.getRoom('Ground.Living')
  assert.equal(living?.area, 30)
  assert.ok(living)
  living.area = 0
  courtyard.query('floor')[0]!.rooms.length = 0
  const result = courtyard.validate()
  if (result.success) result.model.floors.length = 0
  assert.deepEqual(courtyard.measure('floorArea'), squareMeters(68))
  assert.equal(courtyard.getRoom('Living'), undefined)
  assert.equal(courtyard.getWall('Ground.Living'), undefined)
  assert.equal(quinta.getWall('Basement.Garage.west:1')?.assembly, 'Cast')
  assert.notEqual(quinta.getRoom('Ground.Hall')?.x, undefined)
})
test('area follows room polygons across storeys without outdoor spaces', () => {
  assert.equal(quinta.query('room').length, 13)
  assert.equal(quinta.query('room', 'Ground').length, 4)
  assert.equal(quinta.query('pool')[0]?.area, 24)
  assert.equal(quinta.query('terrace')[0]?.area, 65)
  assert.equal(quinta.query('stair').length, 2)
  assert.equal(quinta.measure('floorArea', 'Ground').value, 154)
  assert.equal(quinta.measure('floorArea').value, 394)
  assert.throws(() => quinta.measure('floorArea', 'Roof'), RangeError)
  assert.throws(() => quinta.query('wall', 'Roof'), RangeError)
})
test('shared partition links both rooms and its hosted opening', () => {
  assert.deepEqual(courtyard.dependencies('Ground.Link'), [
    { relation: 'adjacent', kind: 'room', id: 'Ground.Living' },
    { relation: 'adjacent', kind: 'room', id: 'Ground.Kitchen' },
    { relation: 'hosts', kind: 'door', id: 'Ground.D2' },
  ])
  assert.ok(
    courtyard
      .dependencies('Ground.Living')
      .some((d) => d.relation === 'boundary' && d.id === 'Ground.Link'),
  )
  assert.equal(courtyard.query('window').length, 4)
  assert.equal(courtyard.query('door').length, 4)
  assert.throws(() => courtyard.dependencies('Ground.Unknown'), RangeError)
})
test('resources have global IDs and stairs have floor IDs', () => {
  assert.ok(
    quinta.dependencies('Ground.Bay').some((d) => d.relation === 'assembly' && d.id === 'Envelope'),
  )
  assert.ok(quinta.dependencies('Ground.Hall').some((d) => d.id === 'Ground.Lower'))
  assert.ok(quinta.dependencies('Ground.LivingKitchen').some((d) => d.kind === 'material'))
})
test('invalid input preserves diagnostics and blocks queries', () => {
  const broken = project('building Test {')
  const result = broken.validate()
  assert.ok(!result.success)
  assert.throws(
    () => broken.measure('floorArea'),
    (e) => e instanceof ProjectError && e.diagnostics[0]?.code === result.diagnostics[0]?.code,
  )
  assert.throws(() => broken.query('room'), ProjectError)
})
test('quantities normalize to SI and reject incompatible products and overflow', () => {
  const area = multiply(meters(5), millimeters(4000))
  assert.deepEqual(area, { unit: 'm2', value: 20 })
  assert.deepEqual(multiply(area, centimeters(20)), cubicMeters(4))
  assert.deepEqual(multiply(centimeters(20), area), cubicMeters(4))
  assert.ok(Object.isFrozen(area))
  assert.throws(() => meters(NaN), RangeError)
  assert.throws(() => multiply(meters(Number.MAX_VALUE), meters(2)), RangeError)
  // @ts-expect-error Square metres squared are unsupported
  assert.throws(() => multiply(area, area), TypeError)
})
