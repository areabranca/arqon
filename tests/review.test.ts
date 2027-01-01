import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reviewChanges, revision, type EditOperation } from '../sdk/index.js'
const studios = readFileSync('examples/components.arq', 'utf8')
const court = readFileSync('examples/courtyard.arq', 'utf8')
const widen: EditOperation = { kind: 'room', target: 'Ground.East', changes: { width: 6 } }
const rev = await revision(studios)
async function run(source: string, ...operations: EditOperation[]) {
  return reviewChanges(source, { revision: await revision(source), operations })
}
test('candidate includes indirect window changes and takeoff without touching West', async () => {
  const r = await run(studios, widen)
  assert.ok(r.success)
  assert.equal(r.source, studios.replace('width 5 m', 'width 6 m'))
  assert.equal(r.quantities[0]?.delta, 3.5)
  assert.equal(r.quantities[3]?.delta, 354)
  assert.ok(!r.changed.some((e) => e.target.includes('West')))
  assert.equal(
    Reflect.get(r.changed.find((e) => e.target === 'Ground.East_View')!.after!, 'width'),
    4.8,
  )
})
test('content revision tolerates line endings but rejects stale edits', async () => {
  assert.equal(rev, await revision(studios.replaceAll('\n', '\r\n')))
  await assert.rejects(
    reviewChanges(studios + ' ', { revision: rev, operations: [widen] }),
    /Stale/,
  )
})
test('invalid candidates return diagnostics only', async () => {
  const r = await run(studios, { kind: 'room', target: 'Ground.East', changes: { x: 1 } })
  assert.ok(!r.success)
  assert.equal(r.diagnostics[0]?.code, 'A008')
  assert.ok(!('source' in r))
})
test('move a partition atomically with a fixed exterior footprint', async () => {
  const source =
    'building B { floor F { height 3 m room A { at (0 m,0 m) size (4 m,4 m) } room B { at (4 m,0 m) size (4 m,4 m) } } }'
  const a: EditOperation = { target: 'F.A', kind: 'room', changes: { width: 4.5 } }
  assert.equal((await run(source, a)).success, false)
  const r = await run(source, a, { target: 'F.B', kind: 'room', changes: { x: 4.5, width: 3.5 } })
  assert.ok(r.success)
  assert.equal(r.quantities[0]?.delta, 0)
  assert.deepEqual(
    r.model.floors[0]?.rooms.map((s) => s.area),
    [18, 14],
  )
  assert.equal(r.edits.length, 3)
})
test('explicit opening edits preserve comments and mm units', async () => {
  const s = court.replace('width 900 mm', '// width 450 mm\n      width 900 mm')
  const r = await run(s, { target: 'Ground.D3', kind: 'opening', changes: { width: 1, height: 2 } })
  assert.ok(r.success)
  assert.equal(r.source, s.replace('width 900 mm height 2.1 m', 'width 1000 mm height 2 m'))
})
test('reject expressions, generated openings and attempts to bypass operations', async () => {
  const op: EditOperation = { target: 'Ground.D3', kind: 'opening', changes: { width: 1 } }
  await assert.rejects(run(court.replace('width 900 mm', 'width 900 mm + 1 mm'), op), /literal/)
  await assert.rejects(run(studios, { ...op, target: 'Ground.East_View' }), /explicit floor/)
  await assert.rejects(run(studios, widen, widen), /repeated/)
  await assert.rejects(run(studios, { ...widen, changes: { width: 1.1112 } }), /precision/)
  await assert.rejects(
    reviewChanges(
      studios,
      JSON.parse(JSON.stringify({ revision: rev, operations: [widen], source: 'replace' })),
    ),
    /Unexpected/,
  )
  await assert.rejects(run(studios, { ...widen, target: 'East' }), /Unknown/)
})
test('stdio MCP lists only read and propose, uses exact revision and never writes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arqon-review-'))
  try {
    const file = join(dir, 'model.arq')
    writeFileSync(file, studios)
    const messages = [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'read_project' } },
      {
        id: 4,
        method: 'tools/call',
        params: { name: 'propose_changes', arguments: { revision: rev, operations: [widen] } },
      },
      { id: 5, method: 'tools/call', params: { name: 'approve' } },
      {
        id: 6,
        method: 'tools/call',
        params: { name: 'read_project', arguments: { path: 'other.arq' } },
      },
    ]
    const input = messages.map((m) => JSON.stringify({ ...m, jsonrpc: '2.0' })).join('\n') + '\n'
    const results = execFileSync(process.execPath, ['dist/sdk/mcp.js', file], {
      input,
      encoding: 'utf8',
    })
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l).result)
    assert.equal(results.length, 6)
    assert.equal(results[1].tools.length, 9)
    assert.equal(JSON.parse(results[2].content[0].text).revision, rev)
    assert.deepEqual(JSON.parse(results[3].content[0].text).request.operations, [widen])
    assert.equal(results[4].isError, true)
    assert.equal(results[5].isError, true)
    assert.equal(readFileSync(file, 'utf8'), studios)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
import { localOperations } from '../sdk/review.js'
import { compile } from '../sdk/index.js'
test('Courtyard sample transfers 2 m² with a linked kitchen and preserves its far edge', async () => {
  const ops = localOperations(court, 'Transfer 2 m² from Ground.Kitchen to Ground.Living', compile)
  const r = await run(court, ...ops)
  assert.ok(r.success)
  assert.equal(r.quantities[0]?.delta, 0)
  const [a, b] = r.model.floors[0]!.rooms
  assert.equal(a?.area, 32)
  assert.equal(b?.area, 18)
  assert.equal(b!.x + b!.width, 10)
  assert.throws(() =>
    localOperations(court, 'Transfer 2 m² from Ground.Bath to Ground.Living', compile),
  )
})

import { impact, decide, compareVersions } from '../sdk/impact.js'
import { createHash } from 'node:crypto'
const study = readFileSync('examples/decision-impact.arq', 'utf8')
const garden: EditOperation = { kind: 'opening', target: 'Ground.View', changes: { width: 3.6 } }
const far: EditOperation = { kind: 'service', target: 'Ground.Far', changes: { elevation: 0.45 } }
const request = { revision: await revision(study), operations: [garden, far] }
async function gardenDecision() {
  const both = await reviewChanges(study, request)
  assert.ok(both.success)
  const proposal = await revision(both.source)
  const decision = { proposal, reviewer: 'Ana Demo', accept: [garden.target], reject: [far.target] }
  return { both, decision }
}
test('impact distinguishes aperture from wall deductions and nearby services from proven changes', async () => {
  const r = await run(study, garden)
  assert.ok(r.success)
  const a = await impact(study, r, compile)
  const o = a.openings[0]!
  assert.equal(o.openingDeltaM2, 1.8)
  assert.equal(o.hostDeltaM2, -2.136)
  assert.equal(a.pricedDeltaEUR, -42.72)
  assert.equal(a.totalCostDeltaEUR, null)
  assert.deepEqual(o.before.near, [])
  assert.deepEqual(o.after.near, ['Ground.Outlet'])
  assert.deepEqual(o.after.sills, ['Ground.Stone'])
  assert.deepEqual(o.after.shutters, ['Ground.Shade'])
  assert.ok(a.links.some((l) => l.to === 'Ground.Sala' && l.relation === 'room'))
  assert.ok(!a.changes.some((c) => c.target === 'Ground.Outlet'))
  const check = a.tasks.find((t) => t.role === 'electrical')!
  assert.equal(check.basis, 'proximity')
  assert.equal(check.owner, 'Rui Demo')
  assert.equal(new Set(a.tasks.map((t) => t.key)).size, a.tasks.length)
  assert.deepEqual(a.tasks, (await impact(study, r, compile)).tasks)
})
test('partial acceptance recomputes document dependencies and excludes rejected work', async () => {
  const { both, decision } = await gardenDecision()
  const full = await impact(study, both, compile)
  assert.equal(full.deliverables.filter((d) => d.status === 'stale').length, 6)
  const partial = await decide(study, request, decision, compile)
  assert.equal(partial.status, 'partial')
  assert.notEqual(partial.result!.proposal, full.proposal)
  assert.equal(partial.result!.deliverables.filter((d) => d.status === 'stale').length, 5)
  assert.equal(partial.result!.deliverables.find((d) => d.id === 'E02')?.status, 'unaffected')
  assert.equal(partial.result!.tasks.length, 13)
  assert.equal(
    (
      await decide(
        study,
        request,
        { ...decision, accept: [], reject: [far.target, garden.target] },
        compile,
      )
    ).result,
    null,
  )
  for (const d of [
    { reject: [] },
    { reject: [garden.target] },
    { reviewer: ' ' },
    { proposal: request.revision },
  ]) {
    await assert.rejects(decide(study, request, { ...decision, ...d }, compile))
  }
  await assert.rejects(decide(study + ' ', request, decision, compile))
})
test('version comparison retains unknown dependencies and handles opening removal', async () => {
  const s = study.replace('["Ground.Far"]', '["Ground.Missing"]')
  const a = await compareVersions(s, s.replace('2.4 m', '3.6 m'), 'DEMO62', compile)
  assert.equal(a.deliverables.find((d) => d.id === 'E02')?.status, 'unknown')
  await assert.rejects(compareVersions(s, s, 'OTHER', compile))
  const base = readFileSync('examples/garden-study.arq', 'utf8')
  const removed = await compareVersions(base, base.replace(/^    window .*$/m, ''), 'P', compile)
  assert.ok(removed.changes.some((c) => c.target === 'Ground.View' && c.change === 'removed'))
  assert.equal(removed.pricedDeltaEUR, null)
})
test('LegUp links existing versions, rejects stale, ambiguous and edited inputs and never closes tasks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'legup-test-'))
  const save = (file: string, obj: unknown) => {
    const path = join(dir, file)
    writeFileSync(path, JSON.stringify(obj))
    return path
  }
  const version = (id: string, source: string) => ({
    id,
    source,
    sha256: createHash('sha256').update(source).digest('hex'),
  })
  const cli = (action: string, ...args: string[]) =>
    JSON.parse(
      execFileSync(process.execPath, ['tools/impact.mjs', action, ...args], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    )
  try {
    const { decision } = await gardenDecision()
    const packet = await decide(study, request, decision, compile)
    const file = save('decision.json', packet)
    const accepted = await run(study, garden)
    assert.ok(accepted.success)
    const v1 = version('a', study),
      v2 = version('b', accepted.source)
    const data = { format: 'arqon.legup.v1', project: 'DEMO62', latest: 'b', revisions: [v2, v1] }
    const now = save('after.json', data)
    const first = save('before.json', { ...data, latest: 'a', revisions: [v1] })
    const link = (path: string) => cli('link', path, 'DEMO62', 'a', file)
    assert.equal(link(first).baseVersion, 'a')
    assert.throws(() => link(now))
    const comparison = cli('compare', now, 'DEMO62', 'a')
    assert.equal(comparison.versions.to, 'b')
    assert.deepEqual(comparison.result.tasks, packet.result!.tasks)
    assert.equal(
      cli('compare', 'extensions/archicad/legup-export.example.json', 'DEMO', 'r1').versions.to,
      'r2',
    )
    const verify = (path: string, ...extras: string[]) =>
      cli('verify', path, 'DEMO62', 'a', file, ...extras)
    assert.throws(() => verify(first))
    const result = verify(now)
    assert.equal(result.status, 'model-matched')
    assert.equal(result.tasks[0].status, 'pending')
    const evidence = {
      key: result.tasks[0].key,
      reviewer: 'Ana Demo',
      version: 'b',
      project: 'DEMO62',
      revision: result.current,
      reference: 'drawing-1',
    }
    assert.equal(verify(now, save('proof.json', [evidence])).tasks[0].status, 'evidence-recorded')
    assert.throws(() => verify(now, save('duplicate.json', [evidence, evidence])))
    assert.throws(() => verify(now, save('wrong.json', [{ ...evidence, version: 'a' }])))
    assert.throws(() => verify(save('repeated.json', { ...data, revisions: [v1, v2, v2] })))
    assert.throws(() =>
      verify(save('bad.json', { ...data, revisions: [v1, { ...v2, sha256: v1.sha256 }] })),
    )
    assert.equal(
      verify(save('later.json', { ...data, revisions: [v1, version('b', study + ' ')] })).status,
      'review-required',
    )
    packet.result!.tasks.pop()
    save('decision.json', packet)
    assert.throws(() => verify(now))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

import { assess, record, checksum, type Action, type Briefing } from '../sdk/briefing.js'
const briefingText = readFileSync('examples/briefing.json', 'utf8')
const briefCase = () => JSON.parse(briefingText) as Briefing
async function event(b: Briefing, option: string, type: Action['type']): Promise<Action> {
  const { report: r } = await assess(b, compile)
  return {
    type,
    option,
    previous: r.head,
    subject: r.options.find((o) => o.id === option)!.subject,
    actor: 'Reviewer',
    reference: 'Meeting',
    at: '2026-12-31T12:00:00Z',
    ...(type === 'present' ? {} : { presentation: r.presentations[option] ?? 'missing' }),
  }
}
test('briefing keeps approved A distinct from latest C and measures all three design options', async () => {
  const b = briefCase()
  const { report: r } = await assess(b, compile)
  assert.equal(r.approved, 'A')
  assert.equal(r.latest, 'r9')
  assert.deepEqual(r.candidates, ['C'])
  assert.deepEqual(
    r.options.map((o) => o.area),
    [132, 110, 112],
  )
  assert.deepEqual(
    r.options.map((o) => o.blockers),
    [[], ['R3'], []],
  )
  assert.equal(r.options[1]!.checks.find((c) => c.id === 'R3')!.value, 7.2)
  assert.equal(r.options[2]!.pricedDeltaEUR, -1124)
  assert.equal(r.options[2]!.wallDeltaM3, -2.16)
  for (const o of r.options) {
    assert.deepEqual(o.pending, ['P3'])
    assert.ok(Math.abs(o.roomChanges.reduce((sum, c) => sum + c.delta, 0) + o.reductionM2) < 1e-6)
    assert.equal(
      o.revision,
      await revision(readFileSync('examples/briefing-' + o.id.toLowerCase() + '.arq', 'utf8')),
    )
  }
  assert.deepEqual(b, briefCase())
})
test('mandatory unknown, missing room and incompatible references block approval', async () => {
  const b = briefCase()
  b.history = []
  b.requirements.at(-1)!.priority = 'required'
  b.requirements.push({
    id: 'extra',
    label: 'Garage',
    target: 'Ground.Garage',
    priority: 'required',
    metric: 'exists',
  })
  const result = (await assess(b, compile)).report
  assert.deepEqual(result.candidates, [])
  assert.deepEqual(result.options[2]!.blockers, ['P3', 'extra'])
  const shown = await record(b, await event(b, 'C', 'present'), compile)
  await assert.rejects(record(shown, await event(shown, 'C', 'approve'), compile), /mandatory/)
  await assert.rejects(assess(b, compile, study), /outside/)
  b.requirements[0]!.min = 80
  b.requirements[0]!.max = 10
  await assert.rejects(assess(b, compile), /Invalid requirement/)
})
test('decisions require a matching open presentation and preserve prior approved history', async () => {
  const b = briefCase()
  await assert.rejects(record(b, await event(b, 'C', 'approve'), compile), /open presentation/)
  const presented = await record(b, await event(b, 'C', 'present'), compile)
  const approve = await event(presented, 'C', 'approve')
  await assert.rejects(record(presented, { ...approve, presentation: 'another' }, compile))
  const next = await record(presented, approve, compile)
  assert.equal((await assess(next, compile)).report.approved, 'C')
  assert.deepEqual(next.history.slice(0, 4), b.history)
  assert.deepEqual(next.legup, b.legup)
  await assert.rejects(record(next, approve, compile), /Stale/)
  const failed = await record(b, await event(b, 'B', 'present'), compile)
  await assert.rejects(record(failed, await event(failed, 'B', 'approve'), compile), /mandatory/)
  const rejected = await record(failed, await event(failed, 'B', 'reject'), compile)
  assert.equal((await assess(rejected, compile)).report.approved, 'A')
})
test('replay rejects changed models, briefing, evidence, project, repeated IDs and lost versions', async () => {
  const b = briefCase()
  if (!('versions' in b.legup)) throw Error()
  const first = b.legup.versions.find((v) => v.id === 'r7')!
  first.document.arq += ' '
  await assert.rejects(assess(b, compile), /checksum/)
  first.document.sha256 = await checksum(first.document.arq)
  await assert.rejects(assess(b, compile), /changed version/)
  b.options[0]!.sha256 = first.document.sha256
  await assert.rejects(assess(b, compile), /Stale/)
  for (const change of [
    (v: Briefing) => {
      v.history[1]!.reference = 'altered'
    },
    (v: Briefing) => {
      v.goalM2 = 5
    },
    (v: Briefing) => {
      v.project = 'OTHER'
    },
    (v: Briefing) => {
      v.options[1]!.id = 'A'
    },
    (v: Briefing) => {
      v.options[2]!.version = 'r0'
    },
  ]) {
    const a = briefCase()
    change(a)
    await assert.rejects(assess(a, compile))
  }
})
test('offline LegUp import pins options without inventing approvals or overwriting exports', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'brief-'))
  try {
    const b = briefCase()
    const { legup, history, ...input } = b
    assert.ok('versions' in legup && history.length)
    const file = join(dir, 'input.json'),
      archive = join(dir, 'source.json'),
      out = join(dir, 'prepared.json')
    writeFileSync(file, JSON.stringify(input))
    writeFileSync(
      archive,
      JSON.stringify({
        format: 'arqon.legup.v1',
        project: b.project,
        latest: 'r9',
        revisions: legup.versions.map((v) => ({
          id: v.id,
          source: v.document.arq,
          sha256: v.document.sha256,
        })),
      }),
    )
    const run = () =>
      execFileSync(process.execPath, ['tools/briefing.mjs', 'prepare', file, archive, out], {
        stdio: 'pipe',
      })
    run()
    const prepared = JSON.parse(readFileSync(out, 'utf8'))
    assert.equal((await assess(prepared, compile)).report.approved, null)
    assert.throws(run)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

import { quality } from '../sdk/quality.js'
test('quality compares the same route, floor area and use envelope without changing decisions', async () => {
  const b = briefCase()
  const { report: r } = await assess(b, compile)
  const [a, small, c] = r.options.map((x) => x.quality)
  assert.deepEqual(
    r.options.map(
      (x) => x.quality.routes.map((r) => (r.status === 'connected' ? r.distanceM : null))[0],
    ),
    [14.31, 13.649, 13.07],
  )
  assert.equal(a!.circulationPercent, 13.636)
  assert.equal(c!.circulationPercent, 15)
  assert.equal(small!.furniture[0]?.fits, false)
  assert.equal(c!.furniture[0]?.clear, true)
  assert.ok(c!.routes[2]?.status === 'connected' && c!.routes[0]?.status === 'connected')
  assert.deepEqual(c!.routes[2]?.conflicts, ['Desk'])
  assert.equal(c!.routes[3]?.status, 'unknown')
  assert.deepEqual(c!.routes[0]?.doors, ['Ground.Entrada', 'Ground.D1', 'Ground.D2'])
  b.quality!.north = 90
  const next = (await assess(b, compile)).report
  assert.equal(next.approved, 'A')
  assert.equal(next.options[0]?.subject, r.options[0]?.subject)
  assert.notEqual(next.options[0]?.qualityRevision, r.options[0]?.qualityRevision)
  assert.equal(next.options[0]?.quality.spaces[0]?.windows[0]?.azimuth, 90)
  b.quality!.north = -1
  await assert.rejects(assess(b, compile), /Invalid quality/)
})
test('a shared wall cannot substitute for a door, and missing evidence remains unknown', () => {
  const source = readFileSync('examples/briefing-c.arq', 'utf8')
  const r = compile(source.replace(/door D2 [^\n]*/, ''))
  assert.ok(r.success)
  const q = quality(r.model, briefCase().quality)
  assert.equal(q.routes[0]?.status, 'disconnected')
  assert.equal(q.spaces.find((s) => s.id === 'Ground.Cozinha')?.reachable, false)
  assert.deepEqual(q.adjacency.find((w) => w.wall === 'Ground.Copa')?.doors, [])
  const bare = quality(r.model)
  assert.equal(bare.circulationPercent, null)
  assert.equal(bare.spaces[0]?.reachable, null)
  assert.equal(bare.spaces[0]?.windows[0]?.azimuth, null)
  const aligned = compile(source.replace('host Interior offset 1 m', 'host Interior offset 500 mm'))
  assert.ok(aligned.success)
  assert.ok(
    quality(aligned.model, briefCase().quality).sightlines.some((x) => x.room === 'Ground.Quarto1'),
  )
})

import { ventilation, exportIFC, billOfQuantities } from '../sdk/index.js'
const airSource = readFileSync('examples/ventilation.arq', 'utf8')
function airReport(source: string) {
  const result = compile(source)
  assert.ok(result.success, JSON.stringify(result.diagnostics))
  return ventilation(result.model)[0]!
}
test('VMC separates extract and supply, measures both sections and exports IFC4', async () => {
  const s = airReport(airSource)
  assert.deepEqual(s.issues, [])
  assert.deepEqual(s.totals, { supply: 60, extract: 60 })
  assert.equal(s.runs[1]!.velocity.toFixed(3), '0.833')
  assert.equal(s.runs[0]!.velocity.toFixed(3), '0.829')
  const result = compile(airSource)
  assert.ok(result.success)
  const ifc = await exportIFC(result.model)
  assert.equal(ifc.match(/IFCDUCTSEGMENT\(/g)?.length, 6)
  assert.equal(ifc.match(/IFCAIRTERMINAL\(/g)?.length, 4)
  assert.ok(JSON.stringify(billOfQuantities(result.model)).includes('Ventilation/Home/Branch'))
})
test('equal terminal totals cannot hide missing room transfer', () => {
  const s = airReport(airSource.replace('transfer Living to WC flow 60 m3/h', ''))
  assert.deepEqual(s.balances.map(b=>b.net), [60,-60])
  assert.deepEqual(s.issues.map(i=>i.code), ['transfer','transfer'])
})
test('single flow conserves at tee, local fan needs make-up air and access', () => {
  const single = readFileSync('examples/single-flow.arq','utf8')
  assert.deepEqual(airReport(single).issues, [])
  assert.equal(airReport(single).totals.extract, 75)
  assert.ok(airReport(single.replace('flow 30','flow 32')).issues.some(i=>i.target==='Join/extract'))
  const fan = readFileSync('examples/wc-extraction.arq','utf8')
  assert.deepEqual(airReport(fan).issues, [])
  assert.deepEqual(airReport(fan.replace(' access','').replace(/transfer outside.*/, '')).issues.map(i=>i.code), ['access','transfer'])
})
test('air graph flags bypass, disconnected nodes, cycles, location, balance and clearance', () => {
  for (const [a,b,code] of [
    ['from Grille to Turn','from Grille to Roof','bypass'],
    ['duct Intake','node Idle junction at (2 m,2 m,2 m) duct Intake','disconnected'],
    ['from Turn to AHU','from Turn to Turn2 diameter 125 mm flow 60 m3/h mount exposed duct Reverse extract from Turn2 to Turn','cycle'],
    ['extract WC','extract Living','room'],
    ['height 100 mm','height 700 mm','plenum'],
    ['height 100 mm flow 60','height 100 mm flow 80','balance'],
  ] as const) {
    let source = airSource.replace(a,b)
    if(code==='cycle')source=source.replace('duct Intake','node Turn2 junction at (3 m,1 m,2 m) duct Intake')
    assert.ok(airReport(source).issues.some(i=>i.code===code),code)
  }
  assert.ok(airReport(airSource.replace('400 mm, 400 mm','200 mm, 200 mm')).runs.at(-1)!.findings.some(i=>i.code==='shaftFit'))
})
test('air parser rejects invalid dimensions, streams, endpoints, units and hosts', () => {
  for(const [a,b] of [['height 100 mm','height 0 mm'],['from Fresh','from Missing'],['to Lounge','to Grille'],['flow 60','flow 0'],['m3/h','m3'],['extract WC','extract Unknown'],['shaft Core','shaft Gone'],['duct Return','duct Intake']] as const)
    assert.equal(compile(airSource.replace(a,b)).success,false,a)
})
test('a balanced transfer loop without a fresh-air path still needs review',()=>{
  const fan=readFileSync('examples/wc-extraction.arq','utf8')
  const s=airReport(fan.replace('  }\n  ventilation','    room A { at east WC size (2 m, 2 m) }\n    room B { at east A size (2 m, 2 m) }\n  }\n  ventilation')
    .replace('transfer outside','transfer A to B flow 20 m3/h transfer B to A flow 20 m3/h transfer outside'))
  assert.ok(s.balances.every(b=>b.net===0))
  assert.ok(s.issues.some(v=>v.code==='path'&&v.target==='A/B'))
})
