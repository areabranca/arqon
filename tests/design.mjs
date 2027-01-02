import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compile, compareDesign, designRequest, designPrompt, revision } from '../dist/sdk/index.js'
import { readIFC } from '../studio/ifc-reader.ts'
const ex = (s) => readFileSync('examples/' + s, 'utf8')
const source = ex('design-house.arq')
const { program, options } = JSON.parse(ex('design-program.json'))
const req = await designRequest(source, program, compile)
const reply = { requestId: req.requestId, options }
const compare = (response = reply, p = program, s = source) =>
  compareDesign(s, p, response, compile)
test('Codex design compares three independent, compiled alternatives with the same base', async () => {
  const { entries, report: r } = await compare()
  assert.equal(r.baseRevision, await revision(source))
  assert.equal(entries[0].source, source)
  assert.equal(r.professionalReviewRequired, true)
  assert.equal(new Set(r.options.map((o) => o.revision)).size, 4)
  for (const [i, e] of entries.entries()) {
    assert.equal(await revision(e.source), r.options[i].revision)
    assert(compile(e.source).success)
  }
  assert.deepEqual(
    r.options.map((o) => o.grossM2),
    [83.64, 79.54, 83.74, 117.44],
  )
  assert.deepEqual(
    r.options.map((o) => o.budget.estimateEUR),
    [122096, 116356, 122236, 169416],
  )
  assert.deepEqual(
    r.options.map((o) => o.structure.status),
    ['retained', 'retained', 'retained', 'interference'],
  )
  const [base, a, b, c] = r.options
  assert.equal(base.brief.checks[1].status, 'fail')
  assert.equal(a.brief.checks[1].status, 'pass')
  assert.equal(a.brief.checks[3].status, 'fail')
  assert.equal(b.brief.checks[3].status, 'pass')
  assert.equal(a.conflicts.length, 0)
  assert(b.pending.some((x) => x.startsWith('PDM')))
  assert.equal(b.site.municipal.pack, 'PT.OVR.2024')
  assert(c.site.municipal.findings.some((f) => f.key === 'coverage' && f.status === 'outside'))
  assert(c.structure.interferences.some((h) => h.member === 'Piso0.P2'))
  assert(c.conflicts.length >= 4)
  assert(c.budget.balanceEUR < 0)
  assert(c.budget.unpriced > 0)
  assert.equal(base.land.cutM3, base.land.fillM3)
  assert(a.land.cutM3 < base.land.cutM3)
  assert.equal(a.land.coveredM2, a.land.areaM2)
  assert.equal(r.options[0].budget.pricedEUR, null)
  const [instructions, data] = designPrompt(req).split('\nDADOS\n')
  assert.equal(data, JSON.stringify(req))
  assert(!instructions.includes(req.requestId))
  assert(instructions.includes('Gera ' + program.count))
  assert(data.includes('Piso0.Sala'))
})
test('binds the answer to the source, budget and brief and rejects malformed programs', async () => {
  for (const patch of [
    { budgetEUR: 106000 },
    { brief: 'Other' },
    { unitEUR: 1220 },
    { requirements: program.requirements.slice(1) },
  ])
    await assert.rejects(compare(reply, { ...program, ...patch }), /desatualizado/)
  await assert.rejects(compare(reply, program, source + '\n'), /desatualizado/)
  for (const patch of [
    { count: 1 },
    { count: 5 },
    { extra: 'not a program field' },
    { budgetEUR: -10 },
    { unitEUR: NaN },
    { costBasis: '' },
    { requirements: [] },
    { requirements: [...program.requirements, program.requirements[0]] },
  ])
    await assert.rejects(designRequest(source, { ...program, ...patch }, compile))
  await assert.rejects(designRequest('import "part.arq"\n' + source, program, compile))
  await assert.rejects(compare({ ...reply, options: options.slice(1) }))
})
test('rejects altered constraints, broken code, duplicates, ambiguous and overlapping patches', async () => {
  const edit = (...edits) =>
    compare({ ...reply, options: [{ ...options[0], edits }, ...options.slice(1)] })
  for (const [before, after] of [
    ['"zone":"H2"', '"zone":"H1"'],
    ['datum 125 m', 'datum 120 m'],
    ['@footing Poente', '@footing Outra'],
    ['"heightM":6', '"heightM":8'],
  ])
    await assert.rejects(edit({ before, after }, ...options[0].edits), /fixos/)
  await assert.rejects(edit({ before: 'no such room', after: 'other' }), /ambíguo/)
  await assert.rejects(edit({ before: 'room', after: 'wall' }), /ambíguo/)
  await assert.rejects(edit({ before: 'room Sala', after: 'xxx' }), /Linha/)
  await assert.rejects(edit(options[0].edits[0], options[0].edits[0]), /sobrepostas/)
  await assert.rejects(edit(...options[1].edits), /repetida/)
})
test('unknowns stay explicit for missing parcel, price or uncovered terrain', async () => {
  const p = { ...program, unitEUR: null, budgetEUR: null, costBasis: '' }
  const s = source.split('// @parcel')[0].replace('0 m,8 m,16 m', '0 m,4 m,8 m')
  const r = await designRequest(s, p, compile)
  assert.equal(r.base.land.complete, false)
  assert.equal(r.base.land.cutM3, null)
  assert.equal(r.base.land.fillM3, null)
  assert.equal(r.base.budget.estimateEUR, null)
  assert.equal(r.base.site, null)
  const noSite = await designRequest(ex('support-base.arq'), p, compile)
  assert.equal(noSite.base.land, null)
  assert.equal(noSite.base.brief.checks[0].status, 'unknown')
})
test('existing TIN and grid integrate positive and negative heights across the same sloped surface', async () => {
  const s = source.replace(
    '    existing [',
    '    tin { points [(0 m,0 m),(8 m,0 m),(16 m,0 m),(0 m,14 m),(8 m,14 m),(16 m,14 m)] faces [(0,1,4),(0,4,3),(1,2,5),(1,5,4)] }\n    existing [',
  )
  const { base } = await designRequest(s, program, compile)
  assert.equal(base.land.surface, 'tin')
  assert.equal(base.land.cutM3, req.base.land.cutM3)
  assert.equal(base.land.fillM3, req.base.land.fillM3)
  const flat = await designRequest(
    source.replace(/existing \[.*\]/, 'existing [1 m,1 m,1 m,1 m,1 m,1 m]'),
    program,
    compile,
  )
  assert.equal(flat.base.land.cutM3, flat.base.land.areaM2)
  assert.equal(flat.base.land.fillM3, 0)
})
test('pinned IFC and calculation links are reused and raw IFC bytes stay out of the prompt', async () => {
  const reference = await readIFC(readFileSync('examples/engineering.ifc'))
  const ifc = { reference, options: { csv: ex('engineering.csv') } }
  const s = ex('coordination.arq')
  const p = { ...program, count: 2 }
  const request = await designRequest(s, p, compile, ifc)
  assert.equal(request.structure.digest, reference.digest)
  assert(request.structure.boxes.length > 0)
  assert(!designPrompt(request).includes('ISO-10303-21'))
  const response = {
    requestId: request.requestId,
    options: [1.6, 1.8].map((n) => ({
      label: 'Porta ' + n,
      intent: 'Rever',
      edits: [{ before: 'width 1.5 m', after: 'width ' + n + ' m' }],
    })),
  }
  await assert.rejects(compareDesign(s, p, response, compile), /desatualizado/)
  const { report } = await compareDesign(s, p, response, compile, ifc)
  assert.equal(report.ifc.analysisModel, 'Simulação Workshop')
  for (const o of report.options)
    assert(o.structure.interferences.some((h) => h.ifc?.analysisIds.includes('B1')))
})
