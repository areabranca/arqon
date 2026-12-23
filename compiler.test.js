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
  ['6 m, 0','5 m, 0','A008'],['2.8 m','0 m','A006'],
  ['360 cm','2 m2','A004'],['3.6 m','0.1 mm','A005'],
  ['2.8','NaN','A003'],['Courtyard','"x"','A002']
]) test(code,()=>assert.equal(compile(source.replace(from,to)).diagnostics[0].code,code))
test('incomplete edits recover',()=>{
  for(let i=0;i<source.lastIndexOf('}');i++)assert.equal(compile(source.slice(0,i)).success,false)
  assert.ok(compile(source).success)
  assert.equal(compile(source+'extra').success,false)
})

import {wallRuns} from './web/walls.js'
test('shared edge is drawn once with no gap at either end',()=>{
 const rooms=[0,3].map(x=>({x,y:0,width:3,depth:4}))
 const runs=wallRuns(rooms)
 assert.equal(runs.length,5)
 assert.equal(runs.filter(r=>!r.alongX && r.axis===3000).length,1)
})
test('partial adjacency splits the vertical run at both T junctions',()=>{
 const runs=wallRuns([{x:0,y:0,width:3,depth:6},{x:3,y:1,width:3,depth:4}])
 assert.deepEqual(runs.filter(r=>!r.alongX && r.axis===3000).map(r=>[r.start,r.end]),[[0,1000],[1000,5000],[5000,6000]])
})
