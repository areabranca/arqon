import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  compile,
  exportIFC,
  analysisTemplate,
  coordinateStructure,
  engineeringRequest,
  revision,
} from '../dist/sdk/index.js'
import { globalId } from '../dist/sdk/ifc-id.js'
import { readIFC } from '../studio/ifc-reader.ts'

const example = (name) => readFileSync('examples/' + name, 'utf8')
const source = example('coordination.arq'),
  step = example('engineering.ifc'),
  csv = example('engineering.csv')
const bytes = (s) => new TextEncoder().encode(s)
const ref = await readIFC(bytes(step))
const check = (options = {}, s = source) => coordinateStructure(s, compile, ref, options)
const shift = (x, y, z = 0, rotation = 0) => ({ alignment: { x, y, z, rotation } })

test('physical IFC, filled schedule and draft trace one duct to its actual beam across both revisions', async () => {
  const base = example('engineering.arq')
  assert.equal(
    await exportIFC(compile(base).model, { timestamp: new Date('2027-01-01T00:00:00Z') }),
    step,
  )
  const report = await check({ csv })
  assert.equal(report.architectureRevision, await revision(source))
  assert.equal(report.analysisRevision, await revision(base))
  assert.equal(report.coverage.unlinked, 0)
  assert.equal(report.coverage.tested, 12)
  assert.equal(report.findings.length, 1)
  const [hit] = report.findings
  assert.equal(hit.target, 'Ground.Supply')
  assert.equal(hit.globalId, ref.products.find((p) => p.kind === 'Beam').id)
  assert.deepEqual(hit.centerMm, [5000, 3300, 3350])
  assert.deepEqual(hit.boundsOverlapMm, [400, 600, 300])
  const text = engineeringRequest(report)
  for (const key of [
    ref.digest,
    report.architectureRevision,
    report.tableRevision,
    hit.globalId,
    'Ground.B1',
    'Ground.Supply',
    'MINUTA',
  ])
    assert.ok(text.includes(key), key)
  assert.ok(report.professionalReviewRequired)
  const unmapped = await check()
  assert.equal(unmapped.coverage.unlinked, 4)
  assert.match(engineeringRequest(unmapped), /Indicar o elemento/)
  assert.equal(analysisTemplate(ref).trim().split('\n').length, 5)
})
test('unrelated, stale, contradictory and empty external evidence cannot be silently used', async () => {
  for (const bad of [
    csv.replace(ref.digest, '0'.repeat(64)),
    csv.replace(';Beam;', ';Wall;'),
    csv.replace('Ground.B1', 'Ground.C1'),
    csv.replace('Ground.B1', 'Other'),
    csv.replace('Simulação', 'Different'),
    csv.trim() + '\n' + csv.split('\n')[1],
    analysisTemplate(ref),
    csv.replace('Ground.C1;;;;;', 'Ground.C1;;5;;;'),
    csv.replace('Ground.B1;;;;;', 'Ground.B1;A;1e900;;;'),
    csv.replace('Ground.B1;;;;;', 'Ground.B1;A;=2+2;;;'),
    csv.replace('Ground.B1', '"Ground.B1'),
    csv.replace('N_kN', 'N_N'),
  ])
    await assert.rejects(check({ csv: bad }))
  await assert.rejects(check(shift(0, 0, 0, 45)))
  await assert.rejects(check(shift(0, 0.5)))
  await assert.rejects(check({}, 'incomplete'))
  await assert.rejects(
    coordinateStructure(source, compile, { ...ref, groups: ref.groups.slice(1) }),
  )
})
test('read distinct combinations and signed decimal values, including zero, without inferring capacity', async () => {
  const line = csv.split('\n').find((l) => l.includes(';Beam;'))
  const update = csv.replace(
    line,
    line.slice(0, -5) + ';"A;B";-1,5;0;;0.23\n' + line.slice(0, -5) + ';C;3;;;',
  )
  const r = await check({ csv: update })
  const [first, second] = r.products.find((p) => p.kind === 'Beam').table
  assert.deepEqual(
    [first.combination, first.N_kN, first.My_kNm, first.Mz_kNm, first.uz_mm, second.N_kN],
    ['A;B', -1.5, 0, null, 0.23, 3],
  )
  assert.match(engineeringRequest(r), /My_kNm = 0/)
})
test('apply IFC offsets to openings, exclude contact, detect drift and keep the original immutable', async () => {
  const original = JSON.stringify(ref)
  const hits = async (...args) =>
    (await check(shift(...args))).findings.filter((f) => f.target === 'Ground.Entry')
  assert.equal((await hits(-3500, -310)).length, 0)
  assert.equal((await hits(-3500, -311)).length, 1)
  assert.equal((await hits(-3500, -600, 2400)).length, 0)
  assert.equal((await hits(2000, -5000, 0, 90)).length, 1)
  const moved = await check({ ...shift(5, 0), csv })
  assert.equal(moved.findings.filter((h) => h.method === 'bounds' && h.deltaMm === 5).length, 4)
  assert.equal(JSON.stringify(ref), original)
})
test('mesh test rejects an actual IFC wall void and catches a wholly enclosed target', async () => {
  const wallRef = await readIFC(bytes(await exportIFC(compile(source).model)))
  const report = await coordinateStructure(source, compile, wallRef)
  assert.equal(
    report.findings.some((h) => h.target === 'Ground.Entry'),
    false,
  )
  const inside = source.replace(
    /duct Supply .*/,
    'duct Supply { at (4.9 m, 0.5 m) size (100 mm, 100 mm) height 100 mm elevation 1 m }',
  )
  const r = await check({}, inside)
  assert.equal(r.findings[0].method, 'contained')
  assert.equal(r.findings[0].target, 'Ground.Supply')
})
test('honour explicit IFC analytical relationships and leave detached members unlinked', async () => {
  const [model, member, group, relation, detached] = await Promise.all(
    ['model', 'member', 'group', 'relation', 'detached'].map(globalId),
  )
  const product = step.match(/(#\d+)=IFCBEAM\(/)[1]
  const sample = step.replace(
    'ENDSEC;\nEND-ISO',
    `#9001=IFCSTRUCTURALANALYSISMODEL('${model}',$,'Test',$,$,.LOADING_3D.,$,$,$,$);
#9002=IFCSTRUCTURALCURVEMEMBER('${member}',$,'B1',$,$,$,$,.RIGID_JOINED_MEMBER.,#1);
#9003=IFCRELASSIGNSTOGROUP('${group}',$,$,$,(#9002),$,#9001);
#9004=IFCRELASSIGNSTOPRODUCT('${relation}',$,$,$,(#9002),$,${product});
#9005=IFCSTRUCTURALCURVEMEMBER('${detached}',$,'B1',$,$,$,$,.RIGID_JOINED_MEMBER.,#1);
ENDSEC;
END-ISO`,
  )
  const input = await readIFC(bytes(sample))
  assert.deepEqual(input.analysis, [
    { globalId: ref.products.find((p) => p.kind === 'Beam').id, member, models: [model] },
  ])
  const report = await coordinateStructure(source, compile, input)
  assert.equal(report.coverage.unlinked, 3)
  assert.equal(report.coverage.unlinkedMembers, 1)
  assert.ok(engineeringRequest(report).includes(member))
  await assert.rejects(coordinateStructure(source, compile, input, { csv }), /IFC diferente/)
})

test('an absent local column raises a question instead of carrying over an old match', async () => {
  const edited = source.replace(/^ +column C1 .*$/m, '')
  const result = await check({ csv }, edited)
  const missing = result.findings.find((h) => h.method === 'unmatched')
  assert.equal(missing.target, 'Ground.C1')
  assert.ok(engineeringRequest(result).includes('continuidade dos apoios'))
  assert.ok(result.findings.some((h) => h.target === 'Ground.Supply'))
})
