import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  compile,
  designRequest,
  designPrompt,
  reviewDesign,
  revision,
  maxRefinements,
} from '../dist/sdk/index.js'
import { readIFC } from '../studio/ifc-reader.ts'

const ex = (name) => readFileSync('examples/' + name, 'utf8')
const source = ex('design-house.arq')
const { program, options } = JSON.parse(ex('design-program.json'))
const examples = JSON.parse(ex('design-refinements.json'))
async function initial(s = source, p = program, variants = options, ifc) {
  const { requestId } = await designRequest(s, p, compile, ifc)
  return { format: 'arqon.design-study.v1', program: p, reply: { requestId, options: variants } }
}
const study = await initial()
const review = (record) => reviewDesign(source, record, compile)
const root = await review(study)
async function step(view, { parentId, instruction, option }) {
  const { requestId } = await view.prepareRefinement({ parentId, instruction })
  return { parentId, instruction, reply: { requestId, options: [option] } }
}
const first = await step(root, examples[0])
const r1 = await review({ ...study, refinements: [first] })
const second = await step(r1, examples[1])
const r2 = await review({ ...study, refinements: [first, second] })
const third = await step(r2, examples[2])
const record = { ...study, selectedId: 'R2', refinements: [first, second, third] }
test('a follow-up edits exactly its selected source, carries only its ancestry and measures the price of each decision', async () => {
  const q = await r1.prepareRefinement(examples[1])
  assert.equal(q.source, r1.entries.at(-1).source)
  assert.equal(q.parentRevision, await revision(q.source))
  assert.equal(q.baseRevision, await revision(source))
  assert.equal(q.baseRequestId, study.reply.requestId)
  assert.deepEqual(
    q.history.map((x) => x.instruction),
    [first.instruction],
  )
  assert.equal(q.current.budget.balanceEUR, -36)
  assert.equal(q.program.count, 3)
  assert.match(designPrompt(q), /uma única opção/)
  assert.deepEqual(JSON.parse(designPrompt(q).split('\nDADOS\n')[1]), JSON.parse(JSON.stringify(q)))
  assert.equal(root.entries.length, 4)
  assert.equal(root.selectedId, 'A')
  assert.deepEqual(r2.entries.slice(0, 4), root.entries)
  assert.equal(r2.selectedId, 'R2')
  const [kitchen, office] = r2.report.refinements
  assert.deepEqual(kitchen.change.rooms, [{ target: 'Piso0.Cozinha', before: 14, after: 16 }])
  assert.equal(kitchen.change.estimateEUR, 2800)
  assert.deepEqual(kitchen.change.added, ['Acima do orçamento indicativo'])
  assert.equal(office.change.estimateEUR, -1470)
  assert.equal(office.change.balanceEUR, 1470)
  assert.equal(office.change.grossM2, -1.05)
  assert.deepEqual(office.change.removed, kitchen.change.added)
  assert.equal(office.change.brief[0].before, 10)
  assert.equal(office.change.brief[0].after, 9)
  assert.equal(office.change.brief[0].to, 'pass')
  assert(office.change.pdm.find((f) => f.key === 'coverage' && f.before > f.after))
  assert(office.change.pending.some((s) => s.includes('Impermeabilização')))
  assert.equal(r2.report.options.at(-1).budget.balanceEUR, 1434)
  assert.equal(office.change.structure.status, 'retained')
})
test('a sibling branch fixes a column clash and retains open planning findings, including after reload', async () => {
  const q = await r2.prepareRefinement(examples[2])
  assert.deepEqual(q.history, [])
  assert.equal(q.source, root.entries[3].source)
  const next = await review(JSON.parse(JSON.stringify(record)))
  assert.equal(next.selectedId, 'R2')
  assert.deepEqual(next.report.options.slice(0, 6), r2.report.options)
  const last = next.report.refinements.at(-1)
  assert.equal(last.parentId, 'C')
  assert.equal(last.id, 'R3')
  assert(
    last.change.structure.interferences.some(
      (h) => h.member === 'Piso0.P2' && h.state === 'resolved',
    ),
  )
  assert.equal(last.change.estimateEUR, 0)
  assert(next.report.options.at(-1).conflicts.includes('PDM · Ocupação'))
  for (const [i, e] of next.entries.entries()) {
    assert.equal(await revision(e.source), next.report.options[i].revision)
    assert(compile(e.source).success)
  }
  assert.equal(next.report.professionalReviewRequired, true)
})
test('replay rejects stale instructions, changed parents, wrong order, cycles, tampered prices and forged references', async () => {
  for (const parentId of ['base', 'R1', 'X', ''])
    await assert.rejects(root.prepareRefinement({ parentId, instruction: 'alterar' }), /Selecione/)
  for (const instruction of ['', ' ', 'a'.repeat(2001)])
    await assert.rejects(root.prepareRefinement({ parentId: 'A', instruction }), /alteração/)
  for (const refinements of [
    [{ ...first, instruction: 'Fazer outra coisa' }],
    [{ ...first, parentId: 'A' }],
    [second, first],
    [first, first],
    [first, { ...second, parentId: 'R2' }],
    Array(maxRefinements + 1).fill(first),
  ])
    await assert.rejects(review({ ...study, refinements }))
  await assert.rejects(review({ ...record, selectedId: 'R9' }))
  await assert.rejects(
    review({ ...record, program: { ...program, unitEUR: 1350 } }),
    /desatualizado/,
  )
  await assert.rejects(reviewDesign(source + '\n', record, compile), /desatualizado/)
  const edited = structuredClone(record)
  edited.refinements[0].reply.options[0].edits[0].after = 'at east Sala size (4 m,3.8 m)'
  await assert.rejects(review(edited), /R2 · Pedido desatualizado/)
})
test('a refinement must be a single distinct compilable design with fixed terrain and PDM', async () => {
  const variant = first.reply.options[0]
  const check = (options) =>
    review({ ...study, refinements: [{ ...first, reply: { ...first.reply, options } }] })
  for (const options of [[], [variant, variant]]) await assert.rejects(check(options), /única/)
  for (const [before, after, why] of [
    ['"zone":"H2"', '"zone":"H1"', /fixos/],
    ['datum 125 m', 'datum 99 m', /fixos/],
    ['room WC', 'abc', /Linha/],
    ['at east Sala size (4 m,4 m)', 'at east Sala size (4 m,3 m)', /ambíguo/],
  ])
    await assert.rejects(check([{ ...variant, edits: [...variant.edits, { before, after }] }]), why)
  await assert.rejects(
    check([{ ...variant, edits: [{ before: '// Simulação', after: '// Ensaio' }] }]),
    /repetida/,
  )
  await assert.rejects(
    check([{ ...variant, edits: [...variant.edits, ...variant.edits] }]),
    /sobrepostas/,
  )
})
test('the original structural baseline survives a later unrelated edit and unmeasured costs stay unknown', async () => {
  const p = { ...program, unitEUR: null, budgetEUR: null, costBasis: '' }
  const s = await initial(source, p)
  const a = await step(await review(s), {
    parentId: 'B',
    instruction: 'Rever o apoio',
    option: {
      label: 'Pilar deslocado',
      intent: 'Rever estabilidade',
      edits: [{ before: 'column P2 { at (7 m', after: 'column P2 { at (7.2 m' }],
    },
  })
  const b = await step(await review({ ...s, refinements: [a] }), { ...examples[0], parentId: 'R1' })
  const v = await review({ ...s, refinements: [a, b] })
  const delta = v.report.refinements.at(-1).change
  assert.equal(delta.estimateEUR, null)
  assert.equal(delta.balanceEUR, null)
  assert.equal(delta.structure.summary.membersChanged, 0)
  assert.equal(v.report.options.at(-1).structure.status, 'changed')
  assert(v.report.options.at(-1).conflicts.includes('Alteração dos apoios'))
})
test('an IFC-bound step uses the original aligned reference and retains calculation links', async () => {
  const reference = await readIFC(readFileSync('examples/engineering.ifc'))
  const ifc = { reference, options: { csv: ex('engineering.csv') } }
  const s = ex('coordination.arq')
  const option = (before, after) => ({
    label: 'Porta ' + after,
    intent: 'Verificar o vão',
    edits: [{ before: 'width ' + before + ' m', after: 'width ' + after + ' m' }],
  })
  const start = await initial(
    s,
    { ...program, count: 2 },
    [option(1.5, 1.6), option(1.5, 1.7)],
    ifc,
  )
  const v = await reviewDesign(s, start, compile, ifc)
  const goal = { parentId: 'A', instruction: 'Alargar a porta' }
  const req = await v.prepareRefinement(goal)
  assert.equal(req.structure.digest, reference.digest)
  assert(req.structure.tableRevision)
  assert(!designPrompt(req).includes('ISO-10303-21'))
  const refined = { ...start, refinements: [await step(v, { ...goal, option: option(1.6, 1.8) })] }
  await assert.rejects(reviewDesign(s, refined, compile), /desatualizado/)
  const done = await reviewDesign(s, refined, compile, ifc)
  assert(
    done.report.refinements[0].change.structure.interferences.some((h) =>
      h.ifc?.analysisIds.includes('B1'),
    ),
  )
})
