import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  compile,
  structuralImpact,
  compareStructure,
  revision,
  reviewChanges,
} from '../dist/sdk/index.js'
import { readIFC } from '../studio/ifc-reader.ts'

const example = (name) => readFileSync('examples/' + name + '.arq', 'utf8')
const base = example('support-base'),
  wider = example('support-impact')
const option = (source, id = 'project') => ({ id, label: id, source })
const settings = { suggestOffsets: true, gapMm: 100 }
const compare = (source, options = settings, before = base) =>
  structuralImpact(before, [option(source)], compile, options)
const removeFrame = (s) =>
  s
    .split('\n')
    .filter((l) => !/^\s*(column |beam |\/\/ @footing )/.test(l))
    .join('\n')

test('a wider window reaches the post and identifies its beam and pad on the same revision', async () => {
  const report = await compare(wider)
  assert.equal(report.professionalReviewRequired, true)
  assert.equal(report.baseRevision, await revision(base))
  assert.equal(report.reference, null)
  const [first, ...rest] = report.options
  assert.equal(first.status, 'interference')
  assert.equal(first.summary.newInterferences, 1)
  assert.equal(first.interferences[0].target, 'Ground.View')
  assert.equal(first.interferences[0].member, 'Ground.EastPost')
  assert.equal(first.interferences[0].state, 'new')
  assert.deepEqual(first.detail, await compareStructure(base, wider, compile))
  for (const id of ['Ground.View', 'Ground.EastPost', 'Ground.Transfer', 'EastPad'])
    assert(first.affected.some((a) => a.id === id))
  assert.deepEqual(
    rest.map((o) => o.suggestion.offsetMm),
    [1300, 5400],
  )
  for (const proposal of rest) {
    const { request } = proposal.suggestion
    assert.equal(request.revision, await revision(wider))
    assert.equal(proposal.baseRevision, report.baseRevision)
    assert.equal(proposal.status, 'retained')
    assert.equal(proposal.contacts.length, 0)
    assert.equal(proposal.summary.remainingInterferences, 0)
    assert.equal(proposal.openings[0].after.widthMm, 3600)
    const edited = await reviewChanges(wider, request)
    assert(edited.success)
    assert.equal(proposal.candidateRevision, await revision(edited.source))
    await assert.rejects(reviewChanges(base, request), /Stale/)
  }
})
test('equal bearing areas still lose contact at the old location, and removing a post loses the beam end', async () => {
  const moved = base.replace('5 m,-150 mm', '5.1 m,-150 mm')
  const removed = base.replace(/^ +column EastPost.*$/m, '')
  const report = await structuralImpact(
    base,
    [option(moved), option(removed, 'removed'), option(base, 'unchanged')],
    compile,
  )
  const [a, b, c] = report.options
  assert.deepEqual(
    report.options.map((o) => o.status),
    ['changed', 'changed', 'retained'],
  )
  const pad = a.contacts.find((c) => c.id === 'Ground.EastPost' && c.support === 'EastPad')
  assert.deepEqual(
    [pad.beforeM2, pad.afterM2, pad.keptM2, pad.lostM2, pad.gainedM2].map((n) =>
      Number(n.toFixed(5)),
    ),
    [0.09, 0.09, 0.06, 0.03, 0.03],
  )
  assert.equal(b.contacts.find((c) => c.id === 'Ground.Transfer' && c.face === 'end').lostM2, 0.09)
  assert(b.coverage.afterGaps.some((s) => s.includes('Transfer')))
  assert.equal(b.summary.membersChanged, 1)
  assert.equal(c.candidateRevision, report.baseRevision)
  assert.deepEqual(c.affected, [])
})
test('separates existing, modified and resolved hits, and respects lateral study limits', async () => {
  const r = await structuralImpact(
    wider,
    [option(wider), option(wider.replace('3.6 m', '3.15 m'), 'less'), option(base, 'resolved')],
    compile,
  )
  assert.deepEqual(
    r.options.map((o) => o.interferences[0].state),
    ['existing', 'changed', 'resolved'],
  )
  assert.equal(r.options[2].summary.remainingInterferences, 0)
  assert.equal((await compare(wider, {})).options.length, 1)
  const tight = await compare(wider, { ...settings, gapMm: 5000 })
  assert.equal(tight.options.length, 1)
  assert(tight.notes.length)
  const changed = await compare(wider.replace('5 m,-150 mm', '5.1 m,-150 mm'))
  assert.equal(changed.options.length, 1)
  assert.equal(changed.options[0].status, 'changed')
})
test('a fixed IFC column constrains the window even without a native frame, with coverage remaining partial', async () => {
  const reference = await readIFC(readFileSync('examples/engineering.ifc'))
  const alignment = { x: 200, y: -600, z: 0, rotation: 0 }
  const r = await compare(
    removeFrame(wider),
    { ...settings, ifc: { reference, options: { alignment } } },
    removeFrame(base),
  )
  assert.equal(r.reference.ifcSHA256, reference.digest)
  const [first, ...rest] = r.options
  assert.equal(first.interferences[0].memberKind, 'IfcColumn')
  assert.equal(first.interferences[0].state, 'new')
  assert.deepEqual(
    rest.map((o) => o.suggestion.offsetMm),
    [1300, 5500],
  )
  for (const o of rest) assert.equal(o.status, 'incomplete')
  assert.equal(
    (await compare(removeFrame(wider), {}, removeFrame(base))).options[0].status,
    'incomplete',
  )
})
test('reuse the calculation mapping across revisions and carry analysis IDs into interference evidence', async () => {
  const source = example('coordination')
  const reference = await readIFC(readFileSync('examples/engineering.ifc'))
  const csv = readFileSync('examples/engineering.csv', 'utf8')
  const r = await compare(source, { ifc: { reference, options: { csv } } }, source)
  assert.equal(r.reference.analysisModel, 'Simulação Workshop')
  assert(
    r.options[0].interferences.some(
      (h) =>
        h.target === 'Ground.Supply' && h.ifc?.analysisIds.includes('B1') && h.state === 'existing',
    ),
  )
  await assert.rejects(
    compare(
      source,
      { ifc: { reference, options: { csv: csv.replace(/[0-9a-f]{64}/, '0'.repeat(64)) } } },
      source,
    ),
  )
})
test('comparison rejects mismatched projects, incomplete sources, ambiguous options and invalid gaps', async () => {
  await assert.rejects(compare(base.replace('GardenStudy', 'Other')), /edifícios/)
  await assert.rejects(compare('// @legup {"project":"Other"}\n' + base), /@legup/)
  await assert.rejects(compare('import "part.arq"\n' + base), /completo/)
  await assert.rejects(compare(base + ' '.repeat(262144)), /256 KiB/)
  await assert.rejects(compare('building Error {'))
  for (const gapMm of [-1, 0.2, NaN]) await assert.rejects(compare(wider, { gapMm }), /folga/)
  await assert.rejects(
    structuralImpact(base, [option(base), option(wider)], compile),
    /alternativas/,
  )
  await assert.rejects(structuralImpact(base, [], compile), /alternativas/)
})
