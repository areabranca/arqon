import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { compile, renderBrief } from '../sdk/index.js'

const source = readFileSync('examples/interiors.arq', 'utf8')
function model(text: string) {
  const r = compile(text)
  assert.ok(r.success, JSON.stringify(r.diagnostics))
  return r.model
}

test('rendering brief names rooms, materials and keeps a declared study', () => {
  const brief = renderBrief(source, model(source))
  assert.equal(brief.building, 'Interiors')
  assert.equal(brief.rooms.find((r) => r.id === 'Ground.Living')?.area, 20)
  assert.ok(brief.materials.some((m) => m.id === 'Plasterboard' && m.color === '#F4F2EC'))
  assert.equal(brief.floors[0]!.slabs[0]!.id, 'Ground.@slab')
  assert.equal(brief.study, null)
  assert.match(brief.prompt, /Ground\.Living/)
  assert.match(brief.prompt, /Do not add or remove walls/)
  const studied =
    source +
    '\n// @study {"latitude":41.1,"longitude":-8.6,"north":12,"zone":"Europe/Lisbon","date":"2026-06-21","minute":780,"loadsKN":{},"responsible":{}}\n'
  const withStudy = renderBrief(studied, model(studied))
  assert.equal(withStudy.study?.north, 12)
  assert.match(withStudy.prompt, /North is 12 degrees/)
})

test('read_project returns walls, slabs, materials, elevation and the rendering brief', () => {
  const input =
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'read_project', arguments: {} },
    }) + '\n'
  const out = execFileSync(process.execPath, ['dist/sdk/mcp.js', 'examples/interiors.arq'], {
    input,
    encoding: 'utf8',
  })
  const read = JSON.parse(JSON.parse(out).result.content[0].text)
  const ground = read.floors[0]
  assert.equal(read.building, 'Interiors')
  assert.equal(ground.elevation, 0)
  assert.ok(ground.walls.length > 0)
  assert.equal(ground.slabs[0].id, '@slab')
  assert.ok(read.materials.some((m: { id: string }) => m.id === 'OakSlats'))
  assert.equal(read.render.rooms.length, 4)
  assert.equal(read.study, undefined)
})
