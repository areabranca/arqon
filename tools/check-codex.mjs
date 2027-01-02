import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const cwd = resolve(process.argv[2] || 'dist/codex-marketplace/plugins/arqon')
const read = (file) => readFileSync(resolve(cwd, file), 'utf8')
const source = read('components.arq')
const revision = createHash('sha256').update(source).digest('hex')
const server = JSON.parse(read('mcp.json')).mcpServers.arqon
assert.equal(server.command, 'node')
assert.deepEqual(server.args, ['./arqon-mcp.mjs', '--plugin'])
const skills = readdirSync(resolve(cwd, 'skills'))
assert.equal(skills.length, 9)
for (const name of skills)
  assert.ok(
    read('skills/' + name + '/SKILL.md').startsWith('---\nname: ' + name + '\ndescription: '),
  )
const operations = [{ kind: 'room', target: 'Ground.East', changes: { width: 6 } }]
const call = (name, args) => ({ method: 'tools/call', params: { name, arguments: args } })
const messages = [
  { method: 'initialize' },
  { method: 'tools/list' },
  call('read_project', { source }),
  call('propose_changes', { source, revision, operations }),
  call('propose_changes', { source: source + ' ', revision, operations }),
  call('read_project', { path: 'components.arq' }),
  call('read_project', { source: 'é'.repeat(131073) }),
  call('read_project', { source: 'invalid' }),
  call('read_project', { source, path: 'any' }),
  call('write_project', { source }),
]
const input =
  messages.map((m, id) => JSON.stringify({ jsonrpc: '2.0', id, ...m })).join('\n') + '\n'
const results = execFileSync(process.execPath, server.args, { input, cwd, encoding: 'utf8' })
  .trim()
  .split('\n')
  .map((line, id) => {
    const msg = JSON.parse(line)
    assert.equal(msg.id, id)
    return msg.result
  })
assert.equal(results.length, messages.length)
assert.equal(results[0].serverInfo.version, JSON.parse(read('plugin.json')).version)
assert.deepEqual(
  results[1].tools.map((t) => t.name),
  [
    'read_project',
    'propose_changes',
    'inspect_project',
    'query_elements',
    'get_quantities',
    'check_clashes',
    'compare_projects',
    'compare_alternatives',
    'render_project',
  ],
)
for (const t of results[1].tools.slice(0, 2)) assert.ok(t.inputSchema.required.includes('source'))
assert.equal(JSON.parse(results[2].content[0].text).revision, revision)
const proposal = JSON.parse(results[3].content[0].text)
assert.deepEqual(proposal.request, { revision, operations })
assert.equal(proposal.quantities[0].delta, 3.5)
for (const r of results.slice(4)) assert.equal(r.isError, true)
assert.equal(read('components.arq'), source)
console.log('Codex plugin passed nine skill checks, read, proposal and negative cases')
for (const t of results[1].tools.slice(2, -1))
  assert.ok(t.inputSchema.required.includes(t.name==='compare_alternatives'?'caseJson':'project'))
const caseJson=readFileSync('examples/briefing.json','utf8')
const response=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('compare_alternatives',{caseJson,structuralImpact:true})})+'\n',cwd,encoding:'utf8'
}))
const comparison=JSON.parse(response.result.content[0].text)
assert.deepEqual(comparison.candidates,['C'])
assert.equal(comparison.approved,'A')
assert.equal(comparison.structuralImpact.professionalReviewRequired,true)
assert.equal(comparison.structuralImpact.baseRevision,comparison.options[0].revision)
assert.deepEqual(comparison.structuralImpact.options.map(o=>o.candidateRevision),comparison.options.slice(1).map(o=>o.revision))
assert.equal(comparison.options[2].quality.routes[0].distanceM,13.07)
console.log('Packaged briefing comparison passed')
const studySource=readFileSync('examples/design-house.arq','utf8')
const fixture=JSON.parse(readFileSync('examples/design-program.json','utf8'))
const study={format:'arqon.design.v1',source:studySource,program:fixture.program}
function designCase(payload) {
 const input=JSON.stringify({jsonrpc:'2.0',id:1,...call('compare_alternatives',{caseJson:JSON.stringify(payload)})})+'\n'
 const result=JSON.parse(execFileSync(process.execPath,server.args,{input,cwd,encoding:'utf8'})).result
 assert.ok(!result.isError,result.content[0].text.slice(0,200))
 return JSON.parse(result.content[0].text)
}
const {requestId}=designCase(study)
const designs=designCase({...study,reply:{requestId,options:fixture.options}})
assert.deepEqual(designs.options.map(o=>o.structure.status),['retained','retained','retained','interference'])
assert(designs.options[3].budget.balanceEUR<0)
console.log('Packaged Codex design alternatives passed')
const [{parentId,instruction,option}]=JSON.parse(readFileSync('examples/design-refinements.json','utf8'))
const refineCase={
  format:'arqon.refine.v1',source:studySource,
  study:{format:'arqon.design-study.v1',program:fixture.program,reply:{requestId,options:fixture.options}},
  goal:{parentId,instruction},
}
const prepared=designCase(refineCase)
assert.equal(prepared.parentRevision,designs.options[2].revision)
assert(prepared.source.includes(option.edits[0].before))
const refined=designCase({...refineCase,reply:{requestId:prepared.requestId,options:[option]}})
assert.equal(refined.refinements[0].change.estimateEUR,2800)
assert.equal(refined.options.at(-1).budget.balanceEUR,-36)
console.log('Packaged Codex design refinement passed')
const [head, body] = source.split('floor Ground')
assert.ok(body)
const project = {
  entry: 'main.arq',
  files: { 'main.arq': head + '\nimport "rooms.arq"', 'rooms.arq': 'floor Ground' + body },
}
const alternative = {
  ...project,
  files: {
    ...project.files,
    'rooms.arq': project.files['rooms.arq'].replace('width 5 m', 'width 6 m'),
  },
}
const single = (text) => ({ entry: 'test.arq', files: { 'test.arq': text } })
const clash = single(read('coordination.arq'))
const projectRevision = createHash('sha256')
  .update(JSON.stringify([project.entry, Object.entries(project.files)]))
  .digest('hex')
const team = {
  entry: 'Main.arq',
  files: Object.fromEntries(readdirSync(resolve(cwd, 'team')).map((n) => [n, read('team/' + n)])),
}
const checks = [
  call('inspect_project', { project: team }),
  call('inspect_project', { project }),
  call('query_elements', {
    project,
    expectedRevision: projectRevision,
    id: 'Ground.East',
    kind: 'room',
  }),
  call('get_quantities', { project, floor: 'Ground', limit: 1 }),
  call('check_clashes', { project: clash, service: 'Ground.Supply' }),
  call('compare_projects', { project, alternative }),
  call('compare_projects', {
    project: clash,
    alternative: single(read('coordination.arq').replace('3100 mm', '2700 mm')),
  }),
  call('inspect_project', {
    project: { ...project, files: Object.fromEntries(Object.entries(project.files).reverse()) },
  }),
  call('inspect_project', { project: alternative, expectedRevision: projectRevision }),
  call('inspect_project', { project: single('import "../bad.arq"') }),
  call('inspect_project', { project: single('import "test.arq"') }),
  call('inspect_project', { project: single('import "missing.arq"') }),
  call('query_elements', { project, limit: 101 }),
  call('check_clashes', { project, path: 'a.arq' }),
  call('inspect_project', { project: single('é'.repeat(131073)) }),
  call('compare_projects', { project, alternative: single('bad') }),
  call('inspect_project', {
    project: { ...project, files: { ...project.files, 'rooms.arq': 'invalid' } },
  }),
  call('get_quantities', { project, chapter: 'bogus' }),
  call('query_elements', { project, floor: 'Missing' }),
]
const out = execFileSync(process.execPath, server.args, {
  cwd,
  encoding: 'utf8',
  input: checks.map((m, id) => JSON.stringify({ jsonrpc: '2.0', id, ...m })).join('\n') + '\n',
})
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l).result)
assert.equal(out.length, checks.length)
const data = (i) => JSON.parse(out[i].content[0].text)
for (const r of out.slice(0, 8)) assert.equal(r.isError, false, r.content[0].text)
assert.equal(data(0).dependencies.length, 4)
assert.deepEqual(data(1).dependencies, ['rooms.arq'])
assert.equal(data(1).projectRevision, projectRevision)
assert.equal(data(2).rows[0].element.width, 5)
assert.equal(data(3).rows.length, 1)
assert.ok(data(3).total > 1)
assert.equal(data(4).total, 1)
assert.equal(data(5).delta.roomAreaM2, 3.5)
assert.notEqual(data(5).alternativeRevision, projectRevision)
assert.deepEqual(data(6).delta.removedClashes, [data(4).rows[0].id])
assert.equal(data(7).projectRevision, projectRevision)
for (const r of out.slice(8)) assert.equal(r.isError, true)
assert.equal(data(15).side, 'alternative')
assert.equal(data(16).diagnostics[0].location.file, 'rooms.arq')
console.log('19 project analysis scenarios passed')

const render = JSON.parse(
  execFileSync(process.execPath, server.args, {
    cwd,
    encoding: 'utf8',
    input:
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        ...call('render_project', { source, view: 'axon' }),
      }) + '\n',
  }),
).result
assert.equal(render.isError, false)
assert.equal(render.content[1].mimeType, 'image/png')
assert.equal(JSON.parse(render.content[0].text).revision, revision)
assert.equal(Buffer.from(render.content[1].data, 'base64').subarray(1, 4).toString(), 'PNG')
console.log('Packaged Codex PNG preview passed')
const physicalSource = readFileSync('examples/native-skylights.arq','utf8')
const native = JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:physicalSource})})+'\n',cwd,encoding:'utf8'
}))
assert.equal(JSON.parse(native.result.content[0].text).physicalMm.skylights[0].spec.roof,'Twin')
console.log('Packaged native skylight host passed')
const routeSource=readFileSync('examples/route-installation.arq','utf8')
const serviceResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:routeSource})})+'\n',cwd,encoding:'utf8'
}))
const routing=JSON.parse(serviceResult.result.content[0].text)
assert.equal(routing.routingMm.networks[0].pipes.length,14)
assert.equal(routing.routeReview[0].transitions.length,6)
assert.equal(routing.routeReview[0].pipes[1].installation.host,'Ground/Front')
console.log('Packaged native service routing passed')
const airResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/ventilation.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const air=JSON.parse(airResult.result.content[0].text).ventilation[0]
assert.equal(air.runs.length,6)
assert.deepEqual(air.totals,{supply:60,extract:60})
assert.deepEqual(air.issues,[])
console.log('Packaged ventilation passed')
const crawlResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/crawlspace.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const crawl=JSON.parse(crawlResult.result.content[0].text).crawlspaces[0]
assert.equal(crawl.zones[0].exits.length,3)
assert.equal(crawl.volumeM3,38.4)
console.log('Packaged crawlspace passed')
const baseResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/foundations.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const crossingReport=JSON.parse(baseResult.result.content[0].text).foundations[0]
assert.equal(crossingReport.members[1].crossings[0].status,'undersized')
assert.equal(crossingReport.members[1].crossings[0].clearMm,-10)
const perimeterResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/perimeter.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const underground=JSON.parse(perimeterResult.result.content[0].text).perimeter[0]
assert.deepEqual(underground.drains[0].pathToOutfall,['J','Silt','Main'])
assert.deepEqual(underground.liners[1].issues,['noLap'])
console.log('Packaged perimeter review passed')
const terrainResult=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const groundStudy=JSON.parse(terrainResult.result.content[0].text).terrain
assert.deepEqual([groundStudy.cutM3,groundStudy.fillM3,groundStudy.runs[0].worst.cover],[21,21,185])
assert.equal(groundStudy.clashes.results.length,3)
console.log('Packaged terrain review passed')
const surveyPreview=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain.arq','utf8'),terrainSurvey:{
    text:readFileSync('examples/topography-2026-12-10.csv','utf8'),date:'2026-12-10',origin:[50000,150000],vertical:'absolute',radiusM:8
  }})})+'\n',cwd,encoding:'utf8'
}))
const fieldPreview=JSON.parse(surveyPreview.result.content[0].text).terrainSurvey
assert.equal(fieldPreview.measured,8)
assert.equal(fieldPreview.deltaMinMm,100)
assert.equal(fieldPreview.missing,0)
console.log('Packaged survey preview passed')

const dxfPreview=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain.arq','utf8'),terrainSurvey:{
    text:readFileSync('examples/topography.dxf','utf8'),date:'2026-12-10',origin:[50000,150000],vertical:'absolute',radiusM:8,
    dxfLayers:[{layer:'COTAS',role:'points'},{layer:'CURVAS',role:'contour'},{layer:'TALUDE',role:'breakline'}],
    controls:{text:readFileSync('examples/topography-controls.csv','utf8'),date:'2026-12-11'}
  }})})+'\n',cwd,encoding:'utf8'
}))
const topo=JSON.parse(dxfPreview.result.content[0].text).terrainSurvey
assert.equal(topo.tin.faces.length,16)
assert.equal(topo.controls.tin.maxMm,20)
assert.equal(topo.controls.grid.outside,1)
console.log('Packaged DXF survey and controls passed')
const nativeTerrain=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-tin.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const nativeStudy=JSON.parse(nativeTerrain.result.content[0].text).terrain
assert.equal(nativeStudy.tin.faces,16)
assert.equal(nativeStudy.tin.breaklines,1)
assert.ok(Math.abs(nativeStudy.cutM3-41.055)<1e-8)
console.log('Packaged native TIN passed')
const gradingTerrain=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-grading.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const gradingStudy=JSON.parse(gradingTerrain.result.content[0].text).terrain
assert.equal(gradingStudy.pads[0].id,'House')
assert.equal(gradingStudy.pads[0].walls[0].volumeM3,0.875)
assert.ok(Math.abs(gradingStudy.fillM3-3.41625)<1e-8)
console.log('Packaged terrain grading passed')
const polygonTerrain=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-polygon.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const drawnPad=JSON.parse(polygonTerrain.result.content[0].text).terrain.pads[0]
assert.equal(drawnPad.footprintM2,61)
assert.deepEqual(drawnPad.slope,[1,-.5])
assert.deepEqual(drawnPad.boundary[2],[3000,-2000,-65])
console.log('Packaged polygon grading passed')
const multiTerrain=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-multislope.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const multiPad=JSON.parse(multiTerrain.result.content[0].text).terrain.pads[0]
assert.deepEqual(multiPad.vertexLevels,[-100,-70,-130,-40,-110,-90])
assert.equal(multiPad.faces.length,4)
assert.equal(multiPad.slope,null)
assert.equal(multiPad.edgeSlopes[1].cut,2.5)
console.log('Packaged multi-slope grading passed')
const wallTerrain=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-walls.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const insetWall=JSON.parse(wallTerrain.result.content[0].text).terrain.pads[0].walls[0]
assert.deepEqual(insetWall.heights,[450,950])
assert.equal(insetWall.profile[0].topM,0.4)
assert.equal(insetWall.returnLengthM,0)
assert.ok(Math.abs(insetWall.volumeM3-0.5031441570881225)<1e-8)
console.log('Packaged re-entrant retaining wall passed')
const detailsResponse=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-wall-details.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const builtWalls=JSON.parse(detailsResponse.result.content[0].text).terrain.pads[0].walls
assert.ok(Math.abs(builtWalls[0].construction.footingM3-.7065)<1e-8)
assert.deepEqual(builtWalls[1].construction.issues,['outlet','cover'])
assert.equal(builtWalls[0].layers,undefined)
console.log('Packaged retaining wall footing, membrane and drain passed')
const excavationResponse=JSON.parse(execFileSync(process.execPath, server.args, {
  input:JSON.stringify({jsonrpc:'2.0',id:1,...call('read_project',{source:readFileSync('examples/terrain-excavation.arq','utf8')})})+'\n',cwd,encoding:'utf8'
}))
const cuts=JSON.parse(excavationResponse.result.content[0].text).terrain.excavation
assert.ok(Math.abs(cuts.excavationM3-5.056573045157966)<1e-8)
assert.ok(Math.abs(cuts.backfillM3-3.3102681685640443)<1e-8)
assert.equal(cuts.sources.length,4)
assert.equal(cuts.outside,false)
console.log('Packaged foundation and trench earthworks passed')
