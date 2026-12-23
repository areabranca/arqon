import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile } from './index.js'
const source = readFileSync('examples/courtyard.arq','utf8')
test('touching rooms and unit conversion',()=>{
  const {model} = compile(source)
  assert.equal(model.rooms[2].width,3.6)
  assert.equal(model.rooms.reduce((n,r)=>n+r.area,0),68)
  assert.deepEqual(compile(source.replace('360 cm','3600 mm')),compile(source))
})
for (const [from,to,code] of [
  ['Kitchen','Living','A007'],['25 m2','31 m²','A009'],
  ['at east Living','at (5 m, 0 m)','A008'],['2.8 m','0 m','A006'],
  ['360 cm','2 m2','A004'],['360 cm','0.1 mm','A005'],
  ['2.8','NaN','A003'],['Courtyard','"x"','A002']
]) test(code,()=>assert.equal(compile(source.replace(from,to)).diagnostics[0].code,code))
test('incomplete edits recover',()=>{
  for(let i=0;i<source.lastIndexOf('}');i++)assert.equal(compile(source.slice(0,i)).success,false)
  assert.ok(compile(source).success)
  assert.equal(compile(source+'extra').success,false)
})

const model=compile(source).model
test('shared edge has one wall and two owners',()=>{
 const link=model.walls.filter(w=>w.sides.includes('Kitchen.west'))
 assert.equal(link.length,1)
 assert.deepEqual(link[0].sides,['Kitchen.west','Living.east'])
 assert.equal(link[0].id,'Link')
})
test('partial adjacency splits at both T junctions',()=>{
 const text='building A { floor B { height 3 m room C { at (0 m,0 m) size (3 m,6 m) } room D { at (3 m,1 m) size (3 m,4 m) } wall Shared { side C east at 2 m } } }'
 const runs=compile(text).model.walls.filter(w=>w.sides.includes('C.east'))
 assert.deepEqual(runs.map(r=>[r.start,r.end]),[[0,1],[1,5],[5,6]])
 assert.equal(runs[1].id,'Shared')
})
test('door and window voids subtracted from elevations',()=>{
 for(const w of model.walls){
  const area=w.solids.reduce((n,s)=>n+(s.end-s.start)*(s.top-s.bottom),0)
  const voids=w.openings.reduce((n,o)=>n+o.width*o.height,0)
  assert.ok(Math.abs(area+voids-(w.solidEnd-w.solidStart)*model.height)<1e-8)
 }
})
test('relative rooms follow edits',()=>{
 const moved=compile(source.replace('6 m, 5 m','7 m, 5 m')).model
 assert.equal(moved.rooms[1].x,7)
 assert.equal(moved.walls.find(w=>w.id==='Link').axis,7)
})
for(const [a,b,code] of [
 ['east Living','east Missing','A011'],['door D2','door Entry','W001'],
 ['side Office south','side Living north','W002'],
 ['side Office south','side Living east','W003'],
 ['host Front','host Unknown','W004'],['1.7 m','3.2 m','W005'],
 ['Front offset 2 m','Front offset 1 m','W006'],
 ['150 mm','0 mm','W007'],['2.4 m, 3 m','2.3 m, 3 m','W008']
]) test(code,()=>assert.equal(compile(source.replace(a,b)).diagnostics[0].code,code))
test('v0.1 absolute placement and default thickness still compile',()=>{
 const r=compile('building A { floor B { height 3 m room C { at (0 m,0 m) size (2 m,3 m) } } }')
 assert.equal(r.model.walls.length,4)
 assert.ok(r.model.walls.every(w=>w.thickness===0.15))
})
test('wall IDs survive translation without topology changes',()=>{
 const moved=compile(source.replace('(0 m, 0 m)','(-5 m, -2 m)')).model
 assert.deepEqual(moved.walls.map(w=>w.id),model.walls.map(w=>w.id))
})
