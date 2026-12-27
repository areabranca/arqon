import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../sdk/index.js'
import { atOffset, indexProject, placement } from '../studio/navigation.js'

function parse(text: string) {
  const r = compile(text)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}
const source = readFileSync('examples/components.arq', 'utf8')
test('links a placed window to its own declaration and the shared opening', () => {
  const text = '// instance East of Fake { }\r\n' + source.replaceAll('\n', '\r\n')
  const { entries, components } = indexProject(text, parse(text))
  const east = entries.find((e) => e.key === 'Ground.East_View')!
  assert.equal(components.length, 1)
  assert.equal(east.source?.start, text.indexOf('instance East of Studio'))
  assert.equal(east.definition?.start, text.indexOf('window View'))
  assert.equal(atOffset(entries, text.indexOf('self.width'), east.key)?.key, east.key)
  assert.equal(atOffset(entries, text.indexOf('instance West'))?.key, 'Ground.West')
  assert.equal(atOffset(entries, 3), undefined)
})
test('keeps duplicate room names on separate floors and resolves generated walls', () => {
  const text = readFileSync('examples/materials.arq', 'utf8')
  const { entries } = indexProject(text, parse(text))
  const halls = entries.filter((e) => e.name === 'Hall')
  assert.equal(halls.length, 3)
  for (const h of halls) assert.equal(atOffset(entries, h.source!.start)?.key, h.key)
  assert.equal(entries.find((e) => e.key === 'Basement.Garage.west:1')?.source?.name, 'Garage')
})
test('lists storey slabs for automatic and explicit floors', () => {
  const interiors = indexProject(
    readFileSync('examples/interiors.arq', 'utf8'),
    parse(readFileSync('examples/interiors.arq', 'utf8')),
  ).entries.filter((e) => e.kind === 'slab')
  assert.deepEqual(
    interiors.map((e) => e.key),
    ['Ground.@slab'],
  )
  assert.equal(interiors[0]!.facts.Thickness, '120 mm')
  const envelope = indexProject(
    readFileSync('examples/envelope.arq', 'utf8'),
    parse(readFileSync('examples/envelope.arq', 'utf8')),
  ).entries.filter((e) => e.kind === 'slab')
  assert.deepEqual(
    envelope.map((e) => e.key),
    ['Ground.@slab', 'Ground.@slab2', 'Upper.@slab', 'Upper.@slab2'],
  )
})
test('library insertion preserves existing rooms and generates distinct names', () => {
  for (const example of ['components', 'courtyard', 'materials']) {
    let text = readFileSync('examples/' + example + '.arq', 'utf8')
    const original = parse(text)
    for (const n of [1, 2]) {
      const change = placement(text, parse(text), 'Studio', 'Ground')
      for (const e of change.edits) text = text.slice(0, e.start) + e.text + text.slice(e.start)
      const rooms = parse(text).floors.find((f) => f.name === 'Ground')!.rooms
      const old = original.floors.find((f) => f.name === 'Ground')!.rooms
      assert.equal(rooms.at(-1)?.name, 'Studio' + n)
      assert.deepEqual(rooms.slice(0, old.length), old)
    }
  }
})
