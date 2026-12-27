import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
const dir = 'dist/sketchup'
const version = JSON.parse(readFileSync('package.json')).version
const rbz = dir + '/arqon-' + version + '.rbz'
const bundle = execFileSync('unzip', ['-p', rbz, 'arqon/review.js'], { encoding: 'utf8' })
const stub = () => ({
  append() {},
  add() {},
  getContext() {
    return null
  },
})
async function review(text, exporting = false) {
  const dom = {
    insert: { disabled: true },
    mode: {},
    action: {},
    importInfo: {},
    exportInfo: {},
    source: {},
    summary: {},
    report: {},
    title: {},
    floors: stub(),
    storey: stub(),
  }
  let result,
    ready = false
  const window = {
    sketchup: {
      ready() {
        ready = true
      },
      save(value) {
        result = value
      },
      insert(value) {
        result = JSON.parse(value)
      },
    },
  }
  const document = { getElementById: (id) => dom[id], createElement: stub, querySelector: stub }
  runInNewContext(bundle, { window, document, atob, TextDecoder, TextEncoder })
  assert.ok(ready)
  await window[exporting ? 'prepareExport' : 'prepare'](Buffer.from(text).toString('base64'))
  assert.equal(result, undefined, 'must wait for explicit confirmation')
  if (dom.insert.disabled) return dom.report.textContent
  dom.insert.onclick()
  return result
}
assert.match(await review('building Incomplete {'), /Line 1/)
assert.match(await review(readFileSync('examples/team/Main.arq')), /Assemble/)
const fixtures = dir + '/fixtures'
mkdirSync(fixtures, { recursive: true })
let projects = 0,
  meshes = 0
for (const file of readdirSync('examples').filter((x) => x.endsWith('.arq'))) {
  const data = await review(readFileSync('examples/' + file))
  if (file === 'studio-library.arq') {
    assert.match(data, /Expected building/)
    continue
  }
  assert.equal(typeof data, 'object', file + ' failed to compile')
  const items = data.floors.flatMap((f) => f.items)
  for (const i of items) {
    for (const p of i.parts) {
      assert.ok(p.vertices.length >= 4 && p.faces.length >= 4, file + ' ' + i.key)
      assert.match(data.colors[p.material], /^#[0-9a-f]{6}$/i)
      const edges = new Map()
      for (const tri of p.faces) {
        assert.equal(new Set(tri).size, 3)
        for (let j = 0; j < 3; j++) {
          const a = tri[j],
            b = tri[(j + 1) % 3]
          assert.ok(p.vertices[a].every(Number.isFinite))
          const k = Math.min(a, b) + ':' + Math.max(a, b)
          edges.set(k, 1 + (edges.get(k) ?? 0))
        }
      }
      assert.ok(
        [...edges.values()].every((n) => n === 2),
        file + ' ' + i.key + ' has an open edge',
      )
      meshes++
    }
  }
  const count = (k) => items.filter((i) => i.kind === k).length
  const item = (k) => items.find((i) => i.key === k)
  if (file === 'connections.arq') {
    assert.equal(count('wall'), 4)
    assert.equal(count('door'), 2)
    assert.equal(count('window'), 4)
    assert.equal(item('Ground.Entrance.Entry').meta.host, 'Ground.Entrance')
  }
  if (file === 'courtyard.arq') {
    assert.equal(count('wall'), 13)
    assert.equal(item('Ground.Living').meta.area, 30)
    const cut = item('Ground.Ensuite').parts
    assert.equal(cut.length, 3)
    assert.ok(cut[1].vertices.every((v) => v[2] >= 2.1))
  }
  if (file === 'coordination.arq') {
    assert.equal(count('column'), 2)
    assert.equal(data.warnings.length, 2)
  }
  if (file === 'schependomlaan.arq') assert.ok(items.every((i) => i.tag === 'Footprints'))
  if (
    [
      'courtyard.arq',
      'connections.arq',
      'coordination.arq',
      'house.arq',
      'materials.arq',
      'schependomlaan.arq',
    ].includes(file)
  )
    writeFileSync(fixtures + '/' + file + '.json', JSON.stringify(data))
  projects++
}
assert.ok(projects >= 10)
console.log(projects, 'projects and', meshes, 'closed part meshes passed')

const input = JSON.parse(readFileSync(dir + '/export.json', 'utf8'))
const source = await review(JSON.stringify(input), true)
assert.equal(source, readFileSync('dist/bridge/demo.arq', 'utf8'))
const imported = await review(source)
const objects = imported.floors[0].items
assert.equal(objects.length, 8)
for (const element of input.elements) {
  const match = objects.find((i) => i.meta.externalId === element.externalId)
  assert.equal(match.kind, element.kind)
  assert.equal(match.meta.sourceKey, element.floor + '.' + element.id)
}
const changed = structuredClone(input)
changed.elements[2].host = 'Absent'
assert.match(await review(JSON.stringify(changed), true), /needs a wall/)
changed.elements[2].host = 'South'
changed.elements[2].min[0] = 700
assert.match(await review(JSON.stringify(changed), true), /Line .+overlap/i)
console.log('Classified objects exported, recompiled and reimported with source identities')
