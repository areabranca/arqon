import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readIFC } from '../studio/ifc-reader.ts'
import {
  compile,
  alignXY,
  alignReference,
  alignment,
  resolveIFC,
  proposeBatch,
  proposeClearance,
  exportIFC,
  referenceDraft,
  attachReference,
  readReference,
  mapCandidates,
  mapReference,
  proposeIFC,
  compareReferences,
  authoredIds,
} from '../dist/sdk/index.js'

const bytes = (s) => new TextEncoder().encode(s)
const source = readFileSync('examples/hosts.arq', 'utf8')
const step = await exportIFC(compile(source).model)
const ref = await readIFC(bytes(step))
test('IFC4 host relationships, millimetre placement, selective round trip', async () => {
  assert.deepEqual(
    ref.levels.map((l) => l.elevationMm),
    [-90],
  )
  assert.equal(ref.products.length, 4)
  assert.equal(ref.catalog.length, 2)
  assert.deepEqual(ref.catalog.flatMap((w) => w.cuts.map((c) => c.kind)).sort(), ['door', 'window'])
  const draft = referenceDraft(ref.levels).replace('L0', 'Main')
  const { model } = compile(draft)
  assert.equal(model.floors[0].rooms.length, 0)
  const wall = mapCandidates(model, ref.levels, ['Main'], ref.catalog)[0]
  const p = proposeIFC(draft, wall, compile)
  assert.throws(() => proposeIFC(p.next, wall, compile))
  const round = await readIFC(bytes(await exportIFC(p.model)))
  assert.deepEqual(new Set(round.products.map((p) => p.id)), authoredIds(p.model))
  assert.equal(round.products.length, 2)
  assert.equal(round.catalog[0].volume, wall.volume)
})
test('links preserve source, require unique matching storeys and support refresh', () => {
  const levels = [...ref.levels, { name: 'Upper', id: 'u', elevationMm: 3240 }]
  const draft = referenceDraft(levels),
    model = compile(draft).model
  assert.equal(model.floors[0].height, 3.33)
  const mapping = ['L0', 'L1'],
    link = { digest: ref.digest, mapping }
  assert.deepEqual(mapReference(model, levels, mapping), [0, 1])
  assert.throws(() => mapReference(model, levels, ['L1', 'L0']))
  assert.throws(() => mapReference(model, levels, ['L0', 'L0']))
  assert.throws(() => referenceDraft([...levels, levels[1]]))
  const linked = attachReference(draft, link)
  assert.deepEqual(readReference(linked), link)
  assert.throws(() => readReference(linked + linked))
  assert.throws(() => attachReference(draft, { ...link, digest: 'wrong' }))
  const next = attachReference(linked, { ...link, digest: 'a'.repeat(64) })
  assert.ok(next.startsWith(draft))
  assert.equal(readReference(next).digest, 'a'.repeat(64))
})
test('compare by GlobalId and surface authored conflicts', async () => {
  const edited = await readIFC(
    bytes(await exportIFC(compile(source.replace('1186 mm', '1120 mm')).model)),
  )
  const diff = compareReferences(ref, edited, new Set(ref.products.map((p) => p.id)))
  assert.equal(diff.changed.length, 2)
  assert.equal(diff.unchanged, 2)
  assert.deepEqual(diff.conflicts, diff.changed)
  const [p, ...rest] = ref.products
  const replacement = { ...ref, products: [...rest, { ...p, id: 'new' }] }
  const d = compareReferences(ref, replacement, new Set([p.id]))
  assert.deepEqual(d.added, ['new'])
  assert.deepEqual(d.removed, [p.id])
  assert.deepEqual(d.conflicts, [p.id])
  assert.throws(() => compareReferences(ref, { ...ref, products: [...rest, ...rest] }))
})
test('reject incomplete files and unsupported units', async () => {
  await assert.rejects(readIFC(bytes(step.slice(0, -50))), /complete IFC/)
  await assert.rejects(readIFC(bytes(step.replace('.METRE.', '.SECOND.'))), /metric IFC/)
})
const position = { x: 15000, y: 2000, z: 450, rotation: 90 }
const transformed = alignReference(ref, position)
const alignedSource = referenceDraft(transformed.levels)
const mapped = (r) => mapCandidates(compile(alignedSource).model, r.levels, ['L0'], r.catalog)
const walls = mapped(transformed)
test('rigid alignment persists, rotates before translation and invalidates authored placements', () => {
  assert.deepEqual(alignXY(10, 20, position), [14980, 2010])
  assert.deepEqual(alignXY(10, 20, { ...position, rotation: 270 }), [15020, 1990])
  assert.equal(transformed.levels[0].elevationMm, 360)
  assert.equal(ref.levels[0].elevationMm, -90)
  assert.deepEqual(
    readReference(
      attachReference(alignedSource, { mapping: ['L0'], digest: ref.digest, alignment: position }),
    ).alignment,
    position,
  )
  assert.equal(compareReferences(ref, transformed).changed.length, 4)
  assert.throws(() => alignment({ ...position, rotation: 45 }))
  assert.throws(() => alignment({ ...position, z: 0.1 }))
  assert.throws(() => alignment({ ...position, y: Infinity }))
})
test('batch applies once, preserves identities and rejects duplicate selections', async () => {
  const p = proposeBatch(alignedSource, walls, compile)
  const round = await readIFC(bytes(await exportIFC(compile(p.next).model)))
  assert.equal(round.products.length, 4)
  assert.deepEqual(new Set(round.products.map((o) => o.id)), new Set(ref.products.map((o) => o.id)))
  assert.equal(round.levels[0].elevationMm, 360)
  assert.throws(() => proposeBatch(alignedSource, [walls[0], walls[0]], compile))
  assert.throws(() => proposeBatch(alignedSource, [], compile))
  assert.throws(() => proposeBatch(alignedSource, Array(21).fill(walls[0]), compile))
})
test('host resolution preserves siblings and refuses local annotations, changed fills and volume drift', async () => {
  const p = proposeBatch(alignedSource, walls, compile)
  const edited = await readIFC(
    bytes(await exportIFC(compile(source.replace('1186 mm', '1120 mm')).model)),
  )
  const w = mapped(alignReference(edited, position)).find((w) => w.cuts[0]?.kind === 'window')
  const changed = resolveIFC(p.next, w, compile)
  assert.equal(changed.next, p.next.replace('width 1186 mm', 'width 1120 mm'))
  assert.throws(() => resolveIFC(p.next.replace('width 1186', '// Note\nwidth 1186'), w, compile))
  assert.throws(() => resolveIFC(p.next, { ...w, cuts: [] }, compile))
  assert.throws(() => resolveIFC(p.next, { ...w, volume: 0 }, compile))
})
test('cross-storey proposal reduces only provisional height and never clips existing walls', () => {
  const s = referenceDraft([{ elevationMm: -3090 }, { elevationMm: -90 }])
  const w = { ...ref.catalog[0], level: 1, floorName: 'L1', elevationMm: -90, base: -80 }
  assert.throws(() => proposeIFC(s, w, compile), /preceding storey/)
  const p = proposeClearance(s, w, compile)
  assert.equal(p.height, 2920)
  assert.equal(p.model.floors[1].elevation, -0.09)
  assert.equal(p.model.floors[1].walls[0].baseOffset, -0.08)
  assert.throws(() =>
    proposeClearance(
      s.replace(
        'reference',
        'reference\n wall Existing { from (0 mm,0 mm) to (2000 mm,0 mm) height 2990 mm thickness 100 mm }',
      ),
      w,
      compile,
    ),
  )
})

test('paired half-mm IFC faces retain odd thickness on the original integer wall axis', async () => {
  const input =
    'building Pilot { floor F { height 3000 mm construction explicit wall Leaf { from (8428 mm,1214 mm) to (8428 mm,370 mm) base -90 mm height 2710 mm thickness 175 mm } } }'
  const original = compile(input)
  assert.ok(original.success)
  const step = await exportIFC(original.model)
  const x = await readIFC(bytes(step))
  const w = x.catalog[0]
  assert.equal(w.thickness, 175)
  assert.deepEqual(w.start, [8428, 1214])
  assert.deepEqual(w.end, [8428, 370])
  assert.equal(w.volume, 0.400267)
})

test('IFC4 reopens the native surveyed faces, contour and breakline paths in metres', async () => {
  const W = await import('web-ifc')
  const result = compile(readFileSync('examples/terrain-tin.arq','utf8'))
  assert.ok(result.success)
  const grid = result.model.routingMm.terrain
  const ifc = await exportIFC(result.model)
  const api = new W.IfcAPI()
  await api.Init()
  const file = api.OpenModel(bytes(ifc))
  try {
    const shapes = new Map()
    for (const type of [W.IFCGEOGRAPHICELEMENT, W.IFCANNOTATION]) {
      const ids = api.GetLineIDsWithType(file,type)
      for (let i=0;i<ids.size();i++) {
        const product = api.GetLine(file,ids.get(i),true)
        shapes.set(product.Name.value,product.Representation.Representations[0].Items)
      }
    }
    const coords = p => p.map(n=>n.value)
    const points = grid.tin.points.map(([x,y],i)=>[x/1000,y/1000,grid.existing[i]/1000])
    const [existing] = shapes.get('Terrain/Site/existing')
    assert.deepEqual(existing.Coordinates.CoordList.map(coords),points)
    assert.deepEqual(existing.CoordIndex.map(f=>f.map(i=>i.value-1)),grid.tin.faces)
    assert.equal(shapes.get('Terrain/Site/proposed')[0].CoordIndex.length,8)
    for (const [name,paths] of [['Contour',grid.tin.contours],['Breakline',grid.tin.breaklines]]) {
      const curves = shapes.get('Terrain/Site/existing/'+name)
      assert.deepEqual(curves.map(l=>l.Points.map(p=>coords(p.Coordinates))),paths.map(path=>path.map(i=>points[i])))
    }
    assert.match(ifc,/IFCVOLUMEMEASURE\(41\.055\)/)
    assert.match(ifc,/IFCVOLUMEMEASURE\(16\.38\)/)
  } finally { api.CloseModel(file) }
})

for(const [sample,side] of [['terrain-grading','west'],['terrain-polygon','edge5'],['terrain-multislope','edge5'],['terrain-walls','edge0'],['terrain-wall-details','edge0']])
test('IFC4 reopens '+sample+' and a separate closed retaining wall',async()=>{
 const W=await import('web-ifc')
 const {terrainMesh}=await import('../dist/sdk/terrain-grid.js')
 const r=compile(readFileSync('examples/'+sample+'.arq','utf8'))
 assert.ok(r.success)
 const mesh=terrainMesh(r.model.routingMm.terrain,'proposed')
 const api=new W.IfcAPI()
 await api.Init()
 const file=api.OpenModel(bytes(await exportIFC(r.model)))
 try{
   function parts(type,id){
     const ids=api.GetLineIDsWithType(file,type)
     for(let i=0;i<ids.size();i++){
       const product=api.GetLine(file,ids.get(i),true)
       if(product.Name.value===id)return product.Representation.Representations[0].Items
     }
     assert.fail('Missing '+id)
   }
   const [design]=parts(W.IFCGEOGRAPHICELEMENT,'Terrain/Site/proposed')
   assert.deepEqual(design.CoordIndex.map(f=>f.map(i=>i.value-1)),mesh.faces)
   for(const [i,p] of design.Coordinates.CoordList.entries())
     for(const [j,z] of p.entries())assert.ok(Math.abs(z.value-mesh.vertices[i][j])<1e-8)
   const wall=parts(W.IFCWALL,'Terrain/Site/Pad/House/'+side)
   assert.ok(wall.length>0)
   for(const piece of wall)assert.ok(piece.Closed.value===true||piece.Closed.value==='T')
   if(sample==='terrain-wall-details'){
     const {grading}=await import('../dist/sdk/terrain-grid.js')
     const study=grading(r.model.routingMm.terrain).pads[0]
     for(const w of study.walls.slice(0,2)){
       for(const [kind,type] of [['footing',W.IFCFOOTING],['membrane',W.IFCCOVERING],['drain',W.IFCPIPESEGMENT],['gravel',W.IFCBUILDINGELEMENTPROXY],['fabric',W.IFCCOVERING]]){
         const actual=parts(type,'Terrain/Site/Pad/House/'+w.side+'/'+kind)
         assert.equal(actual.length,w.layers[kind].length)
         assert.ok(actual.length>0)
         for(const [index,piece] of actual.entries()){
           assert.equal(piece.Closed.value===true||piece.Closed.value==='T',kind!=='fabric')
           const expected=w.layers[kind][index]
           assert.deepEqual(piece.CoordIndex.map(f=>f.map(i=>i.value-1)),expected.faces)
           for(const [i,p] of piece.Coordinates.CoordList.entries())
             for(const [j,z] of p.entries())assert.ok(Math.abs(z.value-expected.vertices[i][j])<1e-8)
         }
       }
     }
   }
 }finally{api.CloseModel(file)}
})
