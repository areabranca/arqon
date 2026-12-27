import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { wallProfile, toArq } from '../dist/index.js'
const wall = {
  externalId: 'South-1',
  id: 'South',
  kind: 'wall',
  floor: 'Ground',
  elevation: 0,
  floorHeight: 3048,
  min: [0, -127, 0],
  max: [6096, 127, 2540],
}
const snapshot = wallProfile(JSON.parse(readFileSync(0, 'utf8')))
assert.equal(snapshot.application, process.argv[2])
assert.deepEqual(snapshot.elements, [wall])
console.log(toArq(snapshot).source)
