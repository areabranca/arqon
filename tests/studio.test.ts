import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from '../sdk/index.js'
import { atOffset, indexProject, placement } from '../studio/navigation.js'
import { displayNames, finishKey, nameEdits } from '../studio/element-names.js'
import { materialLabel } from '../web/labels.js'
import { palette } from '../studio/construction.js'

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
 ['terrain','Site','terrain'],['terrain','Supply','buried'],
 ['perimeter','Return','membrane'],['perimeter','Ring','perimeterDrain'],
 ['foundations','EastBore','opening'],['foundations','Divider','member'],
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

import { foundations } from '../sdk/index.js'
import { crossings } from '../sdk/foundation-geometry.js'
const baseSource=readFileSync('examples/foundations.arq','utf8')
const revised=baseSource.replace('160 mm sleeve 10 mm','220 mm sleeve 10 mm sealed')
test('foundation net volumes, sleeve fit, local grade and outlet graph',async()=>{
 const model=parse(baseSource)
 const f=foundations(model)[0]!
 assert.equal(f.members.length,6)
 assert.equal(f.grossM3,10.446)
 assert.ok(Math.abs(f.netM3-10.41317)<1e-5)
 const east=f.members[1]!
 assert.equal(east.holes[0]!.clearDiameter,140)
 assert.equal(east.crossings[0]!.clearMm,-10)
 assert.ok(east.crossings[0]!.issues.includes('sealReview'))
 const states=(s:string)=>crawlspaces(parse(s))[0]!.zones.map(z=>z.status)
 assert.deepEqual(states(baseSource),['single','single'])
 assert.deepEqual(states(revised),['multiple','multiple'])
 assert.deepEqual(states(baseSource.replace('grade -750','grade -650')),['isolated','isolated'])
 const ifc=await exportIFC(model)
 for(const re of [/IFCRELVOIDSELEMENT\(/g,/IFCRELFILLSELEMENT\(/g])assert.equal(ifc.match(re)?.length,3)
})
test('missing, displaced, undersized, unsleeved and partial crossings remain distinct',()=>{
 const hit=(s:string)=>foundations(parse(s))[0]!.members[1]!.crossings[0]!
 assert.equal(hit(baseSource).status,'undersized')
 assert.equal(hit(revised).clearMm,20)
 assert.equal(hit(revised.replace(/opening EastBore[^\n]*/,'')).status,'missing')
 assert.equal(hit(revised.replace('(4 m,-600','(4.05 m,-600')).status,'misaligned')
 assert.ok(hit(revised.replace(/ sleeve 10 mm/g,'')).issues.includes('missingSleeve'))
 const model=parse(baseSource.replace('  }\n  crawlspace','    opening MatBore host Mat at (6 m,3 m) diameter 150 mm sleeve 5 mm sealed\n  }\n  crawlspace'))
 const vertical=(z:number)=>crossings(model,'Ground','test',[6000,3000,-1500],[6000,3000,z],50)[0]!
 assert.equal(vertical(0).status,'fits')
 assert.equal(vertical(-1100).status,'partial')
})
test('divider movement updates zones and invalid foundation geometry is rejected',()=>{
 const thick=parse(baseSource.replace('3.85 m','3.7 m').replace('300 mm,6 m,800','600 mm,6 m,800'))
 assert.equal(foundations(thick)[0]!.members[2]!.crossings[0]!.status,'fits')
 const moved=parse(baseSource.replace('3.85 m','3.65 m'))
 assert.equal(crawlspaces(moved)[0]!.zones[0]!.size[0],3800)
 for(const [a,b] of [['Base/Divider','Base/Pier'],['host EastWall','host Unknown'],['160 mm sleeve','900 mm sleeve'],['160 mm sleeve','20 mm sleeve'],['200 mm,6 m,800','0 mm,6 m,800']] as const)
 assert.equal(compile(baseSource.replace(a,b)).success,false,a)
})

import {perimeterReview,billOfQuantities} from '../sdk/index.js'
const perimeterText=readFileSync('examples/perimeter.arq','utf8')
const checkBase=(a:string,b:string)=>perimeterReview(parse(perimeterText.replace(a,b)))[0]!
test('membranes subtract bores and count only declared, touching laps',async()=>{
 const model=parse(perimeterText)
 const f=perimeterReview(model)[0]!
 assert.deepEqual(f.liners[1]!.issues,['noLap'])
 assert.equal(f.liners[1]!.seamMm,6000)
 assert.ok(Math.abs(f.areaM2-(55.8-Math.PI*.11**2))<1e-8)
 const review=checkBase('lap 0','lap 100')
 assert.deepEqual(review.liners.flatMap(p=>p.issues),[])
 assert.ok(Math.abs(review.areaM2-f.areaM2-.6)<1e-8)
 assert.ok(checkBase('strip at (-100','strip at (-120').liners[1]!.issues.includes('gap'))
 assert.ok(checkBase(' sealed','').liners[0]!.issues.includes('seal/Vent'))
 assert.ok(checkBase(' join Screen lap 0 mm','').liners[1]!.issues.includes('unjoined/Screen'))
 const ifc=await exportIFC(model)
 assert.equal(ifc.match(/IFCCOVERING\([^;]*\.MEMBRANE\.\);/g)?.length,4)
 assert.ok(ifc.includes('Perimeter/Base/Ring/2'))
 const bill=billOfQuantities(model)
 assert.equal(bill.find(r=>r.item==='drain_gravel')?.quantity,.932)
 assert.equal(bill.find(r=>r.item==='geotextile')?.quantity,13.621)
})
test('perimeter drains connect to the free face and follow the downstream route',()=>{
 const d=perimeterReview(parse(perimeterText))[0]!.drains[0]!
 assert.equal(d.side,'N')
 assert.equal(d.invert,-440)
 assert.deepEqual(d.pathToOutfall,['J','Silt','Main'])
 assert.deepEqual(d.issues,[])
 for(const [a,b,issue] of [['-650 mm','-651 mm','port'],['-390 mm','-700 mm','port'],['-310 mm','-230 mm','fall/1'],[' geotextile','', 'fabric'],['gravel 100','gravel 0','gravel'],['\n  }\n  foundation','\n    blocked [Silt]\n  }\n  foundation','blocked/Silt']] as const)
 assert.ok(checkBase(a,b).drains[0]!.issues.includes(issue),issue)
})
test('reject invalid membrane, chamber and perimeter drain references',()=>{
 for(const [a,b] of [['join Screen','join Missing'],['to Twin/J','to Twin/Yard'],['face west','face left'],['host Wall face','host Invalid face'],['thickness 4 mm','thickness 0 mm'],['gravel 100','gravel -1'],['(-1200 mm,-450 mm','(-1200 mm,6 m']] as const)
 assert.equal(compile(perimeterText.replace(a,b)).success,false,a)
})

import {terrainReview} from '../sdk/index.js'
import {grade,earthworks,stations} from '../sdk/terrain-grid.js'
const terrainText=readFileSync('examples/terrain.arq','utf8')
test('terrain quantities, foundation depths, open IFC surfaces and vent closure',async()=>{
 const model=parse(terrainText),s=terrainReview(model)!
 assert.deepEqual([s.areaM2,s.cutM3,s.fillM3,s.netFillM3],[168,21,21,0])
 assert.equal(s.members[0]!.absoluteBaseMm,124000)
 assert.equal(s.members[0]!.minDepthMm,900)
 assert.equal(s.vents[0]!.clearMm,-580)
 assert.equal(crawlspaces(model)[0]!.zones[0]!.status,'isolated')
 const changed=parse(terrainText.replace('mount direct','mount external top 400 mm'))
 assert.equal(crawlspaces(changed)[0]!.zones[0]!.status,'single')
 assert.equal(terrainReview(changed)!.vents[0]!.clearMm,420)
 assert.equal(billOfQuantities(model).find(v=>v.item==='site_cut')?.quantity,21)
 const ifc=await exportIFC(model)
 assert.equal(ifc.match(/IFCGEOGRAPHICELEMENT\(/g)?.length,2)
 assert.equal(ifc.match(/IFCTRIANGULATEDFACESET\([^;]*,\.F\.,/g)?.length,2)
 assert.ok(ifc.includes('Buried/Supply/0'))
})
test('clip triangles across zero and sample the interior diagonal, without extrapolation',()=>{
 const t={...parse(terrainText).routingMm!.terrain!,xs:[0,1000],ys:[0,1000],existing:[0,0,0,0],proposed:[-1000,1000,1000,-1000]}
 const e=earthworks(t)
 assert.ok(Math.abs(e.fillM3-1/12)<1e-8)
 assert.ok(Math.abs(e.cutM3-5/12)<1e-8)
 assert.equal(grade(t,-1,0),null)
 const pts=stations(t,[0,1000,0],[1000,0,0])
 assert.deepEqual(pts.map(([x,y])=>grade(t,x,y)),[1000,-1000,1000])
 assert.equal(grade(t,1000,1000),-1000)
})
test('a revised route clears one collision and leaves independent issues visible',()=>{
 const a=terrainReview(parse(terrainText))!,b=terrainReview(parse(terrainText.replaceAll('-330 mm','-800 mm')))!
 assert.equal(a.runs[0]!.worst?.cover,185)
 assert.equal(b.runs[0]!.worst?.cover,655)
 assert.equal(a.clashes.results.length,3)
 assert.equal(b.clashes.results.length,2)
 assert.ok(!b.clashes.results.some(q=>[q.a,q.b].includes('Buried/Supply')))
 assert.ok(a.clashes.results.some(q=>q.status==='separation'))
 const out=terrainReview(parse(terrainText.replace('(-900 mm,-2.5 m','(-900 mm,-10 m')))!
 assert.ok(out.runs[0]!.outside)
})
test('reject invalid terrain axes, cardinality, references and service dimensions',()=>{
 for(const [a,b] of [['-2 m,4 m','4 m,4 m'],['400 mm,-100 mm,-600 mm,','400 mm,-100 mm,'],['floor Ground datum','floor Unknown datum'],['cover 200','cover -1'],['Supply water diameter 90','Supply water diameter 0'],['Supply water','Supply unknown'],['-2.5 m,-330','-200 mm,-330']] as const)
 assert.equal(compile(terrainText.replace(a,b)).success,false,a)
})

test('terrain drawing preserves directed edges, anchor levels and named pad navigation', async () => {
  const { draftFrom, asInput, movePoint, setZ, zAt, insertPoint, removePoint } = await import(
    '../studio/pad-draft.js'
  )
  const { editPad } = await import('../sdk/grading-edit.js')
  const source = readFileSync('examples/terrain-polygon.arq', 'utf8')
  const m = parse(source),
    t = m.routingMm!.terrain!
  const draft = draftFrom(t.pads![0]!)
  assert.equal(draft.edges[5]!.kind, 'wall')
  const pinned = setZ(draft, 2, -50, true)
  assert.equal(pinned.level, -100)
  assert.ok(Math.abs(zAt(pinned, draft.points[2]!) + 50) < 0.001)
  const shifted = setZ(draft, 2, -50, false)
  assert.equal(shifted.level, -85)
  assert.deepEqual(shifted.slope, draft.slope)
  const moved = movePoint(draft, 0, [100, -1000])
  assert.equal(moved.level, -99)
  const extra = insertPoint(moved, 4, [8500, 2000])
  assert.equal(extra.edges[6]!.kind, 'wall')
  assert.deepEqual(removePoint(extra, 4), moved)
  const text = editPad(source, t, 'House', asInput(extra))
  const after = parse(text)
  assert.equal(after.routingMm!.terrain!.pads![0]!.walls[0]!.side, 'edge6')
  const e = indexProject(text, after).entries.find(
    (e) => e.key === 'Ground.@terrain/Site/pad/House',
  )
  assert.equal(e?.source?.start, text.indexOf('pad House'))
})

test('vertex mode edits only the chosen Z, interpolates split edges and round trips the survey', async () => {
  const { draftFrom, asInput, setLevelMode, setZ, movePoint, insertPoint, removePoint } = await import('../studio/pad-draft.js')
  const { editPad } = await import('../sdk/grading-edit.js')
  const src = readFileSync('examples/terrain-multislope.arq','utf8')
  const grid = parse(src).routingMm!.terrain!
  const initial = draftFrom(grid.pads![0]!)
  const edited = movePoint(setZ(initial, 1, -115, true), 0, [100,-1000])
  assert.deepEqual(edited.levels, [-100,-115,-130,-40,-110,-90])
  const split = insertPoint(edited, 1, [1550,-900])
  assert.equal(split.levels![1], -107)
  assert.deepEqual(split.edges[1], edited.edges[0])
  assert.deepEqual(removePoint(split,1),edited)
  const last = insertPoint(initial, 6, [-200,2500])
  assert.equal(last.levels![6],-95)
  assert.deepEqual(removePoint(last,6),initial)
  assert.equal(removePoint(initial,0).level,-70)
  const text = editPad(src,grid,'House',asInput(edited))
  const next = parse(text).routingMm!.terrain!
  assert.deepEqual(next.tin,grid.tin)
  assert.deepEqual(next.buried,grid.buried)
  assert.deepEqual(next.proposed,grid.proposed)
  assert.deepEqual(draftFrom(next.pads![0]!),edited)
  const plane = draftFrom(parse(readFileSync('examples/terrain-polygon.arq','utf8')).routingMm!.terrain!.pads![0]!)
  const converted = setLevelMode(plane,true)
  assert.deepEqual(converted.levels,[-100,-70,-65,-15,-55,-135])
  assert.deepEqual(setLevelMode(converted,false),plane)
  const open = insertPoint(setLevelMode(draftFrom(),true),0,[0,0])
  assert.deepEqual(insertPoint(setZ(open,0,175,false),1,[100,200]).levels,[175,175])
})

test('split and rejoin variable retaining profiles without changing the survey or other sides', async () => {
  const { draftFrom, asInput, insertPoint, removePoint } = await import('../studio/pad-draft.js')
  const { editPad } = await import('../sdk/grading-edit.js')
  const src = readFileSync('examples/terrain-walls.arq','utf8')
  const grid = parse(src).routingMm!.terrain!
  const d = draftFrom(grid.pads![0]!)
  const extra = insertPoint(d,1,[1500,-1000])
  assert.deepEqual(extra.edges[0],{kind:'wall',thickness:250,heights:[450,700]})
  assert.deepEqual(extra.edges[1],{kind:'wall',thickness:250,heights:[700,950]})
  assert.deepEqual(removePoint(extra,1),d)
  const text = editPad(src,grid,'House',asInput(extra))
  const next = parse(text).routingMm!.terrain!
  assert.deepEqual(next.tin,grid.tin)
  assert.deepEqual(next.proposed,grid.proposed)
  assert.deepEqual(next.buried,grid.buried)
  assert.deepEqual(draftFrom(next.pads![0]!),extra)
})

test('Studio wall details survive height changes, splits, edits and removal independently',async()=>{
  const {draftFrom,asInput,insertPoint,removePoint}=await import('../studio/pad-draft.js')
  const {editPad}=await import('../sdk/grading-edit.js')
  const source=readFileSync('examples/terrain-wall-details.arq','utf8')
  const grid=parse(source).routingMm!.terrain!
  const d=draftFrom(grid.pads![0]!)
  const first=d.edges[0]!
  assert.ok(first.kind==='wall'&&first.footing&&first.drain)
  d.edges[0]={...first,heights:[500,960],footing:{...first.footing,width:930},drain:{...first.drain,fall:-2}}
  const split=insertPoint(d,1,[1500,-1000])
  assert.deepEqual(removePoint(split,1),d)
  const text=editPad(source,grid,'House',asInput(split))
  const g=parse(text).routingMm!.terrain!
  assert.deepEqual(draftFrom(g.pads![0]!),split)
  assert.deepEqual(g.tin,grid.tin)
  assert.deepEqual(g.buried,grid.buried)
  d.edges[0]={kind:'wall',thickness:250}
  const removed=parse(editPad(source,grid,'House',asInput(d))).routingMm!.terrain!
  assert.deepEqual(removed.pads![0]!.walls[0],{side:'edge0',thickness:250})
  assert.deepEqual(removed.pads![0]!.walls[1],grid.pads![0]!.walls[1])
})

import { launchProject } from '../studio/launch.js'
test('Studio project links validate a single self-contained source and isolate network requests', async () => {
  const base = 'https://studio.example.com/'
  const samples = { 'Casa.arq': source }
  let calls = 0
  const open = (s: string) =>
    launchProject(new URL(base + s), samples, compile, async (url, options) => {
      calls++
      assert.equal(String(url), base + 'models/private-test.arq')
      assert.equal(options?.redirect, 'error')
      assert.equal(options?.credentials, 'omit')
      assert.equal(options?.mode, 'same-origin')
      return new Response(source)
    })
  assert.equal(await open(''), null)
  assert.equal((await open('?project=casa.arq'))?.source, source)
  const hash = '#arq=' + encodeURIComponent(source + '\n// "+" & revisão')
  assert.equal((await open(hash))?.source, decodeURIComponent(hash.slice(5)))
  for (const s of [
    '?project=',
    '?project=__proto__',
    '?project=Casa.arq&project=Casa.arq',
    '?project=Casa.arq' + hash,
    '?project=https://outside.invalid/a.arq',
    '?project=/models/../a.arq',
    '?project=//outside.invalid/a.arq',
    '?project=/models/%252F.arq',
    '?project=file:///a.arq',
    '#arq=invalid',
    '#arq=import%20%22part.arq%22',
    '#arq=' + encodeURIComponent('á'.repeat(131073)),
  ])
    await assert.rejects(open(s))
  assert.equal(calls, 0)
  assert.equal((await open('?project=/models/private-test.arq'))?.name, 'private-test.arq')
  assert.equal(calls, 1)
  await assert.rejects(
    launchProject(
      new URL(base + '?project=/models/large.arq'),
      samples,
      compile,
      async () => new Response('a'.repeat(262145)),
    ),
    /256 KiB/,
  )
})

test('display names survive a .arq round trip without renaming hosts or project identifiers', () => {
  const original = readFileSync('examples/components.arq', 'utf8').trimEnd()
  const apply = (s: string, id: string, name: string) =>
    nameEdits(s, id, name).reduceRight(
      (source, e) => source.slice(0, e.start) + e.text + source.slice(e.end),
      s,
    )
  const id = 'Ground.East_View'
  let s = apply(original, id, 'Janela “sul” · 01')
  s = apply(s, finishKey('Ground.East'), 'Carvalho natural')
  s = apply(s, 'Upper.East_View', 'Outra janela')
  assert.equal(displayNames(s).get(id), 'Janela “sul” · 01')
  assert.deepEqual(parse(s), parse(original))
  s = apply(s, id, 'Vidro "duplo"')
  assert.equal(displayNames(s).get(id), 'Vidro "duplo"')
  assert.equal(displayNames(s).size, 3)
  s = apply(s, id, '  ')
  assert.equal(displayNames(s).has(id), false)
  assert.equal(displayNames(s).get('Upper.East_View'), 'Outra janela')
  assert.equal(displayNames(s).get(finishKey('Ground.East')), 'Carvalho natural')
  assert.equal(displayNames('// @displayName invalid').size, 0)
  assert.throws(() => nameEdits(s, id, 'x\nroom'))
})
test('wall layer names translate the catalogue and generated variants without changing the source IDs', () => {
  const en = (a: string) => a,
    pt = (_: string, b: string) => b
  assert.equal(materialLabel('ArqXClayBlock', pt), 'Bloco cerâmico')
  assert.equal(materialLabel('SteelStudZone', en), 'Steel stud frame')
  assert.equal(materialLabel('ArqXEPDM', pt), 'Membrana de EPDM')
  for (const key of Object.keys(palette)) {
    assert.equal(materialLabel(key, pt), materialLabel('Arq' + key, pt))
    assert.notEqual(materialLabel(key, en), materialLabel(key, pt))
  }
})

test('profile wall openings use the same identifiers in Explorer and the purchase bill', async () => {
  const { billOfQuantities } = await import('../sdk/bill.js')
  const s = readFileSync('examples/parametric.arq', 'utf8')
  const m = parse(s)
  const { entries } = indexProject(s, m)
  const rows = billOfQuantities(m, {})
  for (const [kind, name] of [['door', 'Entry'], ['window', 'Light']]) {
    const key = 'Ground.Front.' + name
    const e = entries.find((item) => item.key === key)
    assert.equal(e?.kind, kind)
    assert.equal(e?.highlightKey, 'Ground.Front')
    assert.ok(rows.some((r) => r.item === kind && r.elements.includes(key)))
  }
})

test('tile patterns survive reopening, preserve independent faces and reset without changing geometry', async () => {
  const { patternEdits, tilePatterns } = await import('../studio/tile-patterns.js')
  const { defaultPattern } = await import('../sdk/tile-layout.js')
  const original = readFileSync('examples/points.arq', 'utf8').trimEnd().replaceAll('\n', '\r\n')
  const apply = (s: string, changes: Parameters<typeof patternEdits>[1]) =>
    patternEdits(s, changes).reduceRight(
      (source, e) => source.slice(0, e.start) + e.text + source.slice(e.end),
      s,
    )
  const first = { ...defaultPattern, xMm: 140.5, jointMm: 1.5 },
    second = { ...defaultPattern, rotation: 90 as const }
  const entries = new Map([
    ['Ground.BathTiles/1', first],
    ['Ground.BathTiles/2', second],
    ['Ground.Bath/floor', { ...first, rotation: -17.875, alignSide: 3 }],
  ])
  const next = apply(original, entries)
  assert.deepEqual(tilePatterns(next), entries)
  assert.deepEqual(parse(next), parse(original))
  const reset = apply(
    next,
    new Map([
      ['Ground.BathTiles/1', defaultPattern],
      ['Ground.Bath/floor', first],
    ]),
  )
  const after = tilePatterns(reset)
  assert.equal(after.size, 2)
  assert.equal(after.get('Ground.BathTiles/2')?.rotation, 90)
  assert.equal(after.get('Ground.Bath/floor')?.xMm, 140.5)
  assert.equal(
    tilePatterns('// @tileLayout ["foo",{"rotation":45}]\n// @tileLayout invalid').size,
    0,
  )
  assert.equal(reset.replaceAll('\r\n', '').includes('\n'), false)
})

test('3D finish fragments match the oblique plan, the openings and the active revision', async () => {
  const T = await import('three')
  const { billOfQuantities, roomSurfaces } = await import('../sdk/index.js')
  const { buildTileRoom, disposeTileRoom } = await import('../studio/tile-scene.js')
  const m = parse(`building Tiles {
    material Gres { tile (600 mm, 1200 mm) }
    floor Main {
      height 3 m thickness 200 mm
      room A { boundary [(0 m,0 m),(4.8 m,0 m),(4.8 m,2.4 m),(0 m,4 m)] finish Gres }
      wall Back { side A edge3 }
      wall Entry { side A edge4 }
      door D { host Entry offset 1.1 m width 900 mm height 2.2 m }
      window W { host Back offset 1.2 m width 2.1 m height 1.2 m sill 1.1 m }
      tiling Facing { room A material Gres }
    }
  }`)
  const floor = m.floors[0]!,
    room = floor.rooms[0]!
  const list = billOfQuantities(m, {}).flatMap((r) => r.layouts ?? [])
  for (const rotation of [0, 45, -23.75]) {
    const changes = new Map(
      list.map((l) => [
        l.element + '/' + (l.edge === null ? 'floor' : l.edge + 1),
        { ...l.pattern, rotation, xMm: 102.5, yMm: 300 },
      ]),
    )
    const group = buildTileRoom(floor, room, list, changes, 'Main.A/floor')
    group.updateMatrixWorld()
    const triangle = new T.Triangle()
    let faces = 0,
      holes = 0
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh) || !mesh.userData.tileKey) return
      faces++
      const l = list.find(
        (q) => q.element + '/' + (q.edge === null ? 'floor' : q.edge + 1) === mesh.userData.tileKey,
      )!
      const pos = mesh.geometry.getAttribute('position')
      const uv = mesh.geometry.getAttribute('tileCoord')
      let area = 0
      for (let i = 0; i < pos.count; i += 3) {
        triangle.a.fromBufferAttribute(pos, i)
        triangle.b.fromBufferAttribute(pos, i + 1)
        triangle.c.fromBufferAttribute(pos, i + 2)
        area += triangle.getArea()
        assert.equal(uv.getX(i), pos.getX(i))
        assert.equal(uv.getY(i), pos.getY(i))
      }
      const empty = l.holes.reduce((n, h) => n + (h.right - h.left) * (h.top - h.bottom), 0)
      const expected =
        l.edge === null ? roomSurfaces(floor, room).area : (l.widthMm * l.heightMm - empty) / 1e6
      assert.ok(Math.abs(area - expected) < 0.004)
      for (const h of l.holes) {
        holes++
        const ray: import('three').Raycaster = new T.Raycaster(
          new T.Vector3((h.left + h.right) / 2000, (h.bottom + h.top) / 2000, 1).applyMatrix4(
            mesh.matrixWorld,
          ),
          mesh.getWorldDirection(new T.Vector3()).negate(),
        )
        assert.equal(ray.intersectObject(mesh).length, 0)
      }
    })
    assert.equal(faces, 5)
    assert.equal(holes, 2)
    disposeTileRoom(group)
    assert.equal(group.children.length, 0)
  }
})

test('wall grid starts at the interior left edge above the tiling base and excludes returns', async () => {
  const T = await import('three')
  const { tileGrid } = await import('../web/tile-material.js')
  const mesh = new T.Mesh(
    new T.BoxGeometry(4, 2, 0.008).translate(2, 1.3, 0),
    new T.MeshStandardMaterial(),
  )
  tileGrid(mesh, [900, 600], undefined, { kind: 'wall', base: 0.3, width: 4, reverse: true })
  const uv = mesh.geometry.getAttribute('tileCoord'),
    pos = mesh.geometry.getAttribute('position')
  for (let i = 0; i < uv.count; i++) {
    assert.ok(Math.abs(uv.getX(i) - (4 - pos.getX(i))) < 0.00001)
    assert.ok(Math.abs(uv.getY(i) - (pos.getY(i) - 0.3)) < 0.00001)
    assert.equal(uv.getZ(i), Math.abs(mesh.geometry.getAttribute('normal').getZ(i)))
  }
})

test('split one side of a shared finish without losing its neighbouring patterns or roof', async () => {
  const { elevation, zoneEdits, zoneConflict } = await import('../studio/wall-zones.js')
  const { tilePatterns } = await import('../studio/tile-patterns.js')
  const src = `building Z {
    material Slab { tile (500 mm, 1 m) }
    material Paint { color "#89ACFF" }
    floor Main {
      height 3 m thickness 200 mm
      room A { boundary [(0 m,0 m),(4 m,0 m),(4 m,2 m),(0 m,4 m)] }
      tiling All { room A material Slab } // Keep other walls
      roof flat thickness 100 mm
    }
  }
  // @tileLayout ["Main.All/1",{"xMm":0,"yMm":0,"jointMm":3,"rotation":90}]
  // @tileLayout ["Main.All/3",{"xMm":600,"yMm":0,"jointMm":2,"rotation":45}]
  `.replaceAll('\n', '\r\n')
  const first = parse(src).floors[0]!
  const wall = elevation(first, first.rooms[0]!, 2)
  const l = { ...wall.zones[0]!, id: 'Left', width: 1500 }
  const r = {
    id: 'Right',
    left: 1500,
    base: 0,
    width: wall.width - 1500,
    height: wall.height,
    material: 'Paint',
  }
  assert.equal(zoneConflict(wall, [l, { ...r, left: 1499 }]), 'overlap')
  assert.equal(zoneConflict(wall, [l, { ...r, base: 1 }]), 'bounds')
  const rev = zoneEdits(src, wall, [l, r]).reduceRight(
    (s, e) => s.slice(0, e.start) + e.text + s.slice(e.end),
    src,
  )
  const next = parse(rev).floors[0]!
  assert.equal(next.roofThickness, 0.1)
  assert.ok(rev.includes('// Keep other walls'))
  assert.ok(!rev.replaceAll('\r\n', '').includes('\n'))
  assert.deepEqual(
    next.tiling!.map((t) => [t.id, t.edges, t.material]),
    [
      ['All', [0, 1, 3], 'Slab'],
      ['Left', [2], 'Slab'],
      ['Right', [2], 'Paint'],
    ],
  )
  const p = tilePatterns(rev)
  assert.equal(p.get('Main.All/1')!.rotation, 90)
  assert.equal(p.get('Main.Left/3')!.rotation, 45)
  assert.equal(p.has('Main.All/3'), false)
  const second = elevation(next, next.rooms[0]!, 2)
  const remove = zoneEdits(rev, second, [second.zones[1]!]).reduceRight(
    (s, e) => s.slice(0, e.start) + e.text + s.slice(e.end),
    rev,
  )
  assert.equal(tilePatterns(remove).has('Main.Left/3'), false)
  assert.equal(parse(remove).floors[0]!.tiling!.length, 2)
})

test('wall zone editor adds a first finish and keeps a parametric width on material edits', async () => {
  const { elevation, zoneEdits } = await import('../studio/wall-zones.js')
  const src = `building Z { let span = 2 m
    material Stone { tile (500 mm, 1 m) }
    material Paint { color "#eeeeee" }
    floor Ground { height 3 m thickness 200 mm
      room A { at (0 m,0 m) size (4 m,3 m) }
    }
  }`
  const view = (source: string) => {
    const f = parse(source).floors[0]!
    return elevation(f, f.rooms[0]!, 1)
  }
  const added = zoneEdits(src, view(src), [
    { id: 'Band', left: 0, base: 800, width: 2000, height: 700, material: 'Paint' },
  ]).reduceRight((s, e) => s.slice(0, e.start) + e.text + s.slice(e.end), src)
  assert.match(added, /side east width 2000 mm base 800 mm height 700 mm/)
  const linked = added.replace('width 2000 mm', 'width span')
  const wall = view(linked)
  const updated = zoneEdits(linked, wall, [{ ...wall.zones[0]!, material: 'Stone' }]).reduceRight(
    (s, e) => s.slice(0, e.start) + e.text + s.slice(e.end),
    linked,
  )
  assert.ok(updated.includes('width span'))
  assert.equal(view(updated).zones[0]!.material, 'Stone')
  assert.throws(() => zoneEdits(linked, wall, [{ ...wall.zones[0]!, width: 1550 }]), /source/)
})

test('3D finish grids use the individual horizontal and vertical offsets', async () => {
  const { buildTileRoom, disposeTileRoom } = await import('../studio/tile-scene.js')
  const { billOfQuantities } = await import('../sdk/index.js')
  const T = await import('three')
  const m = parse(`building Z {
    material Stone { tile (500 mm, 1 m) }
    material Paint { color "#eeeeee" }
    floor Ground { height 3 m thickness 200 mm
      room A { at (0 m,0 m) size (4 m,3 m) }
      tiling Band { room A side south height 800 mm material Paint }
      tiling Left { room A side south width 2 m base 800 mm material Stone }
      tiling Right { room A side south offset 2 m base 800 mm material Stone }
    }
  }`)
  const f = m.floors[0]!
  const list = billOfQuantities(m, {}).flatMap((r) => r.layouts ?? [])
  const g = buildTileRoom(f, f.rooms[0]!, list, new Map(), 'Ground.Right/1', m.materials)
  const meshes = new Map<string, import('three').Mesh>()
  g.traverse((o) => {
    if (o instanceof T.Mesh && o.userData.tileKey) meshes.set(o.userData.tileKey, o)
  })
  const a = meshes.get('Ground.Left/1')!,
    b = meshes.get('Ground.Right/1')!
  assert.equal(a.parent, b.parent)
  assert.deepEqual(a.position.toArray(), [0, 0.8, 0.004])
  assert.deepEqual(b.position.toArray(), [2, 0.8, 0.004])
  assert.equal(a.parent!.children.filter((c) => c.position.z === 0.004).length, 3)
  disposeTileRoom(g)
})

test('moving an elevation divider preserves the union of both finish zones', async () => {
  const { elevation, zoneConflict, zoneDividers } = await import('../studio/wall-zones.js')
  const m = parse(readFileSync('examples/wall-zones.arq', 'utf8'))
  const floor = m.floors[0]!
  const wall = elevation(floor, floor.rooms[0]!, 2)
  const d = zoneDividers(wall.zones, 1)[0]!
  assert.equal(d.position, 2100)
  const zones = d.move(2754)
  assert.equal(zones[1]!.width, 2754)
  assert.equal(zones[2]!.left, 2754)
  assert.equal(zones[1]!.width + zones[2]!.width, wall.width)
  assert.equal(zoneConflict(wall, zones), undefined)
  assert.equal(d.move(wall.width)[2]!.width, 1)
  const bands = [zones[0]!, { ...zones[1]!, width: wall.width }]
  const moved = zoneDividers(bands, 1)[0]!.move(630)
  assert.equal(moved[0]!.height, 630)
  assert.equal(moved[1]!.base, 630)
  assert.equal(moved[1]!.height, wall.height - 630)
})
