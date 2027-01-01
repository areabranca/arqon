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

import {crawlspaces,exportIFC} from '../sdk/index.js'
const voidSource=readFileSync('examples/crawlspace.arq','utf8')
test('native Explorer keys are unique and resolve to the declaration even with duplicate local names',()=>{
 for(const [file,name,kind] of [
 ['crawlspace','Link','passage'],['ventilation','Branch','duct'],['native-site-walls','Garden','siteWall'],
 ['native-skylights','Studio','skylight'],['route-installation','Drop','pipe'],['native-drainage','downpipe','drainage'],
 ['route-installation','Core','serviceShaft'],['native-gullies','Yard','node']
 ] as const){
 const text='// '+kind+' '+name+'\r\n'+readFileSync('examples/'+file+'.arq','utf8').replaceAll('\n','\r\n')
 const {entries}=indexProject(text,parse(text))
 const e=entries.find(e=>e.name===name&&e.key.includes('.@'))
 assert.equal(e?.source?.kind,kind,file)
 assert.ok(e!.source!.start>10)
 assert.equal(atOffset(entries,e!.source!.start,e!.key)?.key,e!.key)
 assert.equal(new Set(entries.map(v=>v.key)).size,entries.length)
 }
})
test('crawlspace reports connected exits and volume independently of room ventilation',async()=>{
 const model=parse(voidSource)
 const space=crawlspaces(model)[0]!
 assert.equal(space.volumeM3,38.4)
 assert.deepEqual(space.zones.map(z=>z.exits.length),[3,3])
 assert.equal(space.vents[3]!.path.at(-1)![2],3600)
 assert.equal((await exportIFC(model)).match(/IFCDUCTSEGMENT\(/g)?.length,6)
 const closed=voidSource.replace('to East','to East blocked')
 assert.deepEqual(crawlspaces(parse(closed))[0]!.zones.map(z=>z.status),['single','multiple'])
 for(const text of [closed.replace('mount direct','mount direct blocked'),closed.replace('grade -800','grade -650')])
 assert.deepEqual(crawlspaces(parse(text))[0]!.zones.map(z=>z.status),['isolated','multiple'])
})
test('reject invalid crawlspace geometry, adjacency, references and diameters',()=>{
 for(const [a,b] of [['-1 m','-100 mm'],['to East','to West'],['Ground/Front','Ground/Gone'],['at (4 m','at (3 m'],['at (4 m','at (5 m'],['diameter 240','diameter 810'],['offset 3 m','offset 0 m'],['vent Grille','vent Link']] as const)
 assert.equal(compile(voidSource.replace(a,b)).success,false,a)
})
