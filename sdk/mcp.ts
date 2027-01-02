#!/usr/bin/env node
import { designRequest,compareDesign } from './design.js'
import { reviewDesign } from './refinement.js'
import {previewTerrainSurvey,type TerrainSurvey} from './index.js'
import {terrainReview} from "./terrain.js"
import {perimeterReview} from "./perimeter.js"
import {foundations} from "./foundations.js"
import {crawlspaces} from "./crawlspace.js"
import {ventilation} from "./ventilation.js"
import { stormwater } from './stormwater.js'
import { quality } from './quality.js'
import { assess, archive, type Briefing } from './briefing.js'
import { structuralImpact } from './support-impact.js'
import { impact } from './impact.js'
import { thermal, insulation } from './thermal.js'
import { connections, footings } from './supports.js'
import { render, assetIds } from './visual.js'
import { analysisTools, analyze } from './mcp-analysis.js'
import { interiorSchedule } from './interior.js'
import { billOfQuantities } from './bill.js'
import { screenCircuits } from './circuits.js'
import { installationSchedule } from './installation.js'
import { changeRequestSchema, versions } from './contracts.js'
import { fieldReview } from './field-review.js'
import { planning } from './planning.js'
import { screenPortugal } from './portugal.js'
import { createInterface } from 'node:readline'
import { readFile } from 'node:fs/promises'
import {
  findClashes,
  suggestElevation,
  compile,
  revision,
  reviewChanges,
  pointSchedule,
  serviceSchedule,
  listedSlabs,
  readStudy,
  renderBrief,
  type ChangeRequest,
} from './index.js'

const file = process.argv[2]
const plugin = file === '--plugin'
if (!plugin && !file?.endsWith('.arq')) throw Error('Usage: arqon-mcp project.arq')
const object = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const inline = (schema: ReturnType<typeof object>) =>
  plugin
    ? object(
        {
          source: {
            type: 'string',
            description: 'Complete single-file .arq text, unchanged. No paths.',
            maxLength: versions.maxBytes,
          },
          ...schema.properties,
        },
        ['source', ...schema.required],
      )
    : schema
const reports = analysisTools(plugin)
const tools = [
  {
    name: 'read_project',
    description:
      'Read the current revision, native service runs and installation reviews, rooms, walls, slabs, materials, floor elevations, structure, services, typed service lengths, electrical, plumbing, data, alarm, solar and heating points with circuits, commands and missing connections, suspended ceilings, underfloor heating, tube and cable quantities, a bill of quantities, a Portuguese screen of electrical circuits, clashes, planning, survey reconciliation, municipal PDM and PT findings when declared, hosted openings, a declared @study, and a rendering brief. Distances are in metres except PT fields ending in Mm, which use millimetres.',
    inputSchema: inline(
      object(
        {
          terrainSurvey: object({
            text:{type:'string',maxLength:8388608,description:'Inline XYZ, CSV or text DXF (with dxfLayers), never a path. Preview on existing grid only.'},
            date:{type:'string',description:'YYYY-MM-DD'},
            unit:{enum:['m','cm','mm']},vertical:{enum:['absolute','relative']},
            origin:{type:'array',items:{type:'number'},minItems:2,maxItems:2,description:'Grid origin in metres'},
            rotationDeg:{type:'number'},offsetM:{type:'number'},radiusM:{type:'number',exclusiveMinimum:0},
            storage:{enum:['tin','grid']},
            dxfLayers:{type:'array',minItems:1,items:object({layer:{type:'string'},role:{enum:['points','contour','breakline']}})},
            controls:object({text:{type:'string',maxLength:1048576,description:'Independent inline XYZ or CSV, excluded from the TIN'},date:{type:'string'},unit:{enum:['m','cm','mm']}},['text','date']),
            previous:object({text:{type:'string',maxLength:1048576},date:{type:'string'},unit:{enum:['m','cm','mm']}},['text','date']),
          },['text','date','vertical','radiusM']),
          quality: { type: 'boolean', description: 'Room and door adjacency and exterior window ratios. For named routes and zones use compare_alternatives.' },
          thermal: {
            type: 'boolean',
            description:
              'Screen architectural junctions, insulation, membrane seams, roof drainage paths, skylights, multi-plane catchments and site walls, fences, gates, footing conflicts, stormwater chambers, grated gullies, sediment traps and routes including blocked outlets, overflows and rainfall screening. Return review proposals only. No heat-flow calculation.',
          },
          supports: {
            type: 'boolean',
            description:
              'Use true to return only geometric wall, roof, slab, beam, column and footing contacts, bearing areas and centroid offsets. No design verification.',
          },
        },
        [],
      ),
    ),
  },
  {
    name: 'propose_changes',
    description:
      'Validate atomic absolute dimensions in metres. Return request JSON, measured impacts, dependent drawings and draft LegUp tasks for Studio review. Never writes.',
    inputSchema: inline(changeRequestSchema()),
  },
  ...reports,
  {
    name: 'compare_alternatives',
    description: 'For arqon.design.v1 supply source and program as caseJson to get requestId, constraints and base measures. Compose alternatives as exact text edits and repeat with reply for design, budget, terrain, PDM and support comparison. For arqon.refine.v1 supply source, study and goal (parentId, instruction), then add reply with one option editing the returned source. Also read an explicit arqon.briefing.v1 JSON case, including LegUp versions. Report routes, furniture clearances, zone transitions, window ratios, measured requirements, missing evidence, net room area deltas, partial costs and client history. Set structuralImpact for geometric support and interference changes against the same base. No decisions or writes.',
    inputSchema: object({caseJson:{type:'string',minLength:1,maxLength:4194304},structuralImpact:{type:'boolean'}},['caseJson']),
    annotations:{readOnlyHint:true},
  },
  {
    name: 'render_project',
    description:
      'Return a PNG of the first floor by default. For Cycles use scope building for all elevations, world XYZ and optional material overrides by ID. Technical axon/top by default. Blender 4.3 styles realistic, clay and depth support cardinal views, exterior, named @camera, or explicit eye and target in local metres. Choose either view or camera.',
    inputSchema: inline(
      object(
        {
          floor: { type: 'string' },
          view: {
            type: 'string',
            description: 'axon, top, exterior, north, south, east, west or named camera',
          },
          style: { type: 'string', enum: ['technical', 'realistic', 'clay', 'depth'] },
          camera: object(
            {
              eye: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
              target: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3 },
              lens: { type: 'number', minimum: 12, maximum: 150 },
              ortho: { type: 'number', exclusiveMinimum: 0 },
            },
            ['eye', 'target', 'lens'],
          ),
          trees: { type: 'boolean' },
          ground: { type: 'boolean' },
          sky: { type: 'boolean' },
          sunlight: { type: 'boolean' },
          lighting: { type: 'string', enum: ['morning', 'afternoon', 'study'] },
          scope: { type: 'string', enum: ['floor', 'building'] },
          resolution: { type: 'string', enum: ['preview', '1080p', '4k'] },
          materials: {
            type: 'object',
            additionalProperties: object(
              {
                color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
                texture: {
                  type: 'string',
                  enum: ['plain', 'plaster', 'concrete', 'metal', 'wood', 'stone', 'tile'],
                },
                roughness: { type: 'number', minimum: 0, maximum: 1 },
                metalness: { type: 'number', minimum: 0, maximum: 1 },
                scale: { type: 'number', minimum: 0.05, maximum: 20 },
              },
              [],
            ),
          },
          treePositions: {
            type: 'array',
            maxItems: 12,
            description: 'X, Y, tree size in metres',
            items: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } },
          },
          groundLevel: { type: 'number', minimum: -1000000, maximum: 1000000 },
          exposure: { type: 'number', minimum: -6, maximum: 6 },
          lights: {
            type: 'array',
            maxItems: 32,
            items: object(
              {
                target: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } },
                size: { type: 'number', minimum: 0.05, maximum: 10 },
                at: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } },
                watts: { type: 'number', minimum: 1, maximum: 5000 },
                color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
              },
              ['at', 'watts', 'color'],
            ),
          },
          enhance: {
            type: 'boolean',
            description:
              'Return Cycles first, then depth, class mask, editable mask and local AI derivative. Realistic only.',
          },
          catalogue: {
            type: 'object',
            description: 'Leg-Up local legup.catalogue/1 EUR product snapshot',
          },
          calibration: {
            type: 'object',
            additionalProperties: object({
              observed: { type: 'string' },
              target: { type: 'string' },
            }),
          },
          constructionPhase: {
            type: 'string',
            enum: ['structure', 'closure', 'insulation', 'finish'],
            description:
              'Conceptual exterior wall layers for facade variants. Use roof false for inspection.',
          },
          profile: { type: 'string', enum: ['standard', 'exterior', 'interior', 'presentation'] },
          temperature: { type: 'number', minimum: 2000, maximum: 10000 },
          assets: {
            type: 'array',
            maxItems: 48,
            items: object(
              {
                sku: { type: 'string' },
                id: { type: 'string', enum: assetIds },
                at: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } },
                rotation: { type: 'number', minimum: -360, maximum: 360 },
                size: {
                  type: 'array',
                  minItems: 3,
                  maxItems: 3,
                  items: { type: 'number', minimum: 0.005, maximum: 30 },
                },
                color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$' },
              },
              ['id', 'at'],
            ),
          },
          quality: { type: 'string', enum: ['draft', 'final'] },
          roof: { type: 'boolean' },
        },
        [],
      ),
    ),
    annotations: { readOnlyHint: true },
  },
]
async function call(name: string, args: ChangeRequest) {
  if (!args || typeof args !== 'object' || Array.isArray(args))
    throw Error('Expected tool arguments object.')
  if (!tools.some((t) => t.name === name)) throw Error('Unknown tool')
  if (name==='compare_alternatives') {
    const raw=Reflect.get(args,'caseJson')
    const check = Reflect.get(args, 'structuralImpact')
    if (typeof raw !== 'string' || Buffer.byteLength(raw)>4194304 ||
      Object.keys(args).some(k=>!['caseJson','structuralImpact'].includes(k)) ||
      (check!==undefined&&typeof check!=='boolean')) throw Error('Provide caseJson up to 4 MiB and optional structuralImpact boolean')
    const input=JSON.parse(raw)
    if(input?.format==='arqon.design.v1'||input?.format==='arqon.refine.v1'){
      const {source,program,reply}=input
      if(typeof source!=='string'||(!plugin && await revision(source)!==await revision(await readFile(file!,'utf8'))))
        throw Error('A revisão de base difere do projeto aberto.')
      if(input.format==='arqon.refine.v1'){
        const {study,goal}=input
        if(!reply) return (await reviewDesign(source,study,compile)).prepareRefinement(goal)
        const step={parentId:goal?.parentId,instruction:goal?.instruction,reply}
        const refined={...study,refinements:[...(study?.refinements??[]),step]}
        return (await reviewDesign(source,refined,compile)).report
      }
      if(!reply){
        const {requestId,baseRevision,base}=await designRequest(source,program,compile)
        return {requestId,baseRevision,base}
      }
      return (await compareDesign(source,program,reply,compile)).report
    }
    const brief:Briefing=input
    const {report}=await assess(brief,compile,plugin?undefined:await readFile(file!,'utf8'))
    if(!check)return report
    const {rows}=archive(brief)
    const options=brief.options.map(o=>({id:o.id,label:o.label,source:rows.find(r=>r.id===o.version)!.source}))
    const base=options.find(o=>o.id===brief.base)!
    const study=await structuralImpact(base.source,options.filter(o=>o!==base),compile)
    return {...report,structuralImpact:{...study, options:study.options.map(o=>({
      id:o.id, label:o.label, candidateRevision:o.candidateRevision, status:o.status, summary:o.summary,
      coverage:o.coverage, affected:o.affected.slice(0,40), contacts:o.contacts.slice(0,40),
      interferences:o.interferences.slice(0,40),
      omitted:{affected:Math.max(0,o.affected.length-40),contacts:Math.max(0,o.contacts.length-40),
        interferences:Math.max(0,o.interferences.length-40)}
    }))}}
  }
  if (reports.some((t) => t.name === name)) return analyze(name, args, plugin ? undefined : file)
  const { source: text, ...requestArgs } = args as ChangeRequest & { source?: unknown }
  if (
    plugin &&
    (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text) > versions.maxBytes)
  )
    throw Error('Expected complete .arq source up to 262144 UTF-8 bytes.')
  const source = plugin ? (text as string) : await readFile(file!, 'utf8')
  if (plugin) args = requestArgs
  if (name === 'render_project') {
    if (Buffer.byteLength(source) > versions.maxBytes) throw Error('Source too large')
    const result = compile(source)
    if (!result.success) return result
    const { image, passes, ...frame } = await render(result.model, source, { ...args })
    return {
      image,
      passes,
      metadata: {
        width: 1024,
        height: 768,
        scope: 'floor',
        ...frame,
        revision: await revision(source),
        coverage:
          frame.style === 'technical'
            ? 'One floor with opening cuts.'
            : 'Simplified closed conventional fills, hosted form fills and structural solids. First assembly finish on conventional walls. Furniture is optional render context. No MEP or surveyed terrain. Landscape is illustrative.',
      },
    }
  }
  if (name === 'read_project') {
    if('terrainSurvey' in args){
      const o=args.terrainSurvey
      if(Object.keys(args).length!==1||!o||typeof o!=='object'||Array.isArray(o)||
        Object.keys(o).some(k=>!['text','date','unit','vertical','origin','rotationDeg','offsetM','radiusM','previous','dxfLayers','controls','storage'].includes(k)))
        throw Error('Use terrainSurvey alone with inline point data')
      if('previous' in o&&(!o.previous||typeof o.previous!=='object'||Array.isArray(o.previous)||Object.keys(o.previous).some(k=>!['text','date','unit'].includes(k))))
        throw Error('Invalid previous survey')
      if('controls' in o&&(!o.controls||typeof o.controls!=='object'||Array.isArray(o.controls)||Object.keys(o.controls).some(k=>!['text','date','unit'].includes(k))))
        throw Error('Invalid control file')
      if('dxfLayers' in o&&(!Array.isArray(o.dxfLayers)||o.dxfLayers.some(s=>!s||typeof s!=='object'||Object.keys(s).some(k=>!['layer','role'].includes(k)))))
        throw Error('Invalid DXF layers')
      const {report}=await previewTerrainSurvey(source,o as TerrainSurvey)
      return {revision:report.sourceRevision,terrainSurvey:report}
    }
    const options = args as { supports?: unknown; thermal?: unknown; quality?: unknown }
    if (
      Object.keys(args).some((k) => k !== 'supports' && k !== 'thermal' && k !== 'quality') ||
      ('thermal' in options && typeof options.thermal !== 'boolean') ||
      ('quality' in options && typeof options.quality !== 'boolean') || [options.supports,options.thermal,options.quality].filter(Boolean).length>1 ||
      ('supports' in options && typeof options.supports !== 'boolean')
    )
      throw Error('Expected one optional report flag (thermal, quality or supports).')
    const r = compile(source)
    if (!r.success) return r
    const { model } = r
    if (options.quality) return {revision:await revision(source),quality:quality(model)}
    if (options.thermal)
      return { revision: await revision(source), thermal: thermal(model, insulation(source)) }
    if (options.supports)
      return { revision: await revision(source), connections: connections(model, footings(source)) }
    function ptScreen() {
      try {
        return screenPortugal(source, model)
      } catch (e) {
        return { error: String(e) }
      }
    }
    async function siteScreen() {
      try {
        const plan = planning(source, model)
        return plan.survey || source.includes('@fieldReview')
          ? { ...plan, fieldReview: await fieldReview(source) }
          : plan
      } catch (e) {
        return { error: String(e) }
      }
    }
    const schedule = serviceSchedule(model)
    const points = pointSchedule(model)
    const interior = interiorSchedule(model)
    const { rows: tubesAndCables, unrouted } = installationSchedule(model)
    const circuits = screenCircuits(model)
    const routes = new Map<string, number | null>()
    function route(service: string) {
      if (!routes.has(service)) routes.set(service, suggestElevation(model, service))
      return routes.get(service)
    }
    return {
      contracts: versions,
      ...(model.routingMm ? {
        routingMm:model.routingMm,
        ventilation:ventilation(model),
        crawlspaces:crawlspaces(model),
        foundations:foundations(model),
        perimeter:perimeterReview(model),
        terrain:terrainReview(model),
        routeReview:stormwater(model).map(n=>({
          roof:n.spec.roof,transitions:n.transitions,
          pipes:n.pipes.map(p=>({from:p.from,to:p.to,lengthM:p.lengthM,installation:p.installation})),
          issues:n.issues,routes:n.routes
        }))
      } : {}),
      ...(model.physicalMm ? {physicalMm:model.physicalMm} : {}),
      revision: await revision(source),
      ...(/^[ \t]*\/\/[ \t]*@(?:parcel|pdm|survey)\b/m.test(source)
        ? { planning: await siteScreen() }
        : {}),
      ...(/^[ \t]*\/\/[ \t]*@pt\b/m.test(source) ? { portugal: ptScreen() } : {}),
      ...(schedule.length ? { services: schedule } : {}),
      ...(points.points.length ? { points } : {}),
      ...(interior.ceilings.length || interior.underfloor.length ? { interior } : {}),
      ...(tubesAndCables.length ? { installation: { quantities: tubesAndCables, unrouted } } : {}),
      ...(circuits.findings.length ? { circuits } : {}),
      bill: billOfQuantities(model),
      clashes: findClashes(r.model).map((c) => ({ ...c, suggestedElevation: route(c.service) })),
      building: model.building,
      materials: model.materials,
      assemblies: model.assemblies,
      ...(/^[ \t]*\/\/[ \t]*@study\b/m.test(source) ? { study: readStudy(source) } : {}),
      render: renderBrief(source, model),
      floors: r.model.floors.map((f) => ({
        name: f.name,
        elevation: f.elevation,
        height: f.height,
        slab: f.slab,
        ...(f.roofThickness ? { roofThickness: f.roofThickness } : {}),
        rooms: f.rooms,
        walls: f.walls,
        slabs: listedSlabs(f),
        members: f.members ?? [],
        ...(f.ceilings ? { ceilings: f.ceilings } : {}),
        ...(f.shutters ? { shutters: f.shutters } : {}),
        ...(f.sills ? { sills: f.sills } : {}),
        ...(f.slats ? { slats: f.slats } : {}),
        openings: f.walls.flatMap((w) => w.openings.map((o) => ({ ...o, host: w.id }))),
      })),
    }
  }
  const result = await reviewChanges(source, args)
  if (!result.success) return result
  const { request, changed, quantities } = result
  return { request, changed, quantities, impact: await impact(source,result,compile) }
}
const send = (id: unknown, body: object) =>
  console.log(JSON.stringify({ jsonrpc: '2.0', id, ...body }))
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let msg
  try {
    msg = JSON.parse(line)
  } catch {
    send(null, { error: { code: -32700, message: 'Parse error' } })
    continue
  }
  if (msg?.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    send(null, { error: { code: -32600, message: 'Invalid request' } })
    continue
  }
  const { method, id, params } = msg
  if (id === undefined) continue
  if (method === 'initialize')
    send(id, {
      result: {
        protocolVersion: versions.mcp,
        capabilities: { tools: {} },
        serverInfo: { name: 'arqon', version: '1.0.0-rc.18.86' },
      },
    })
  else if (method === 'ping') send(id, { result: {} })
  else if (method === 'tools/list') send(id, { result: { tools } })
  else if (method === 'tools/call') {
    try {
      const data = await call(params?.name, params?.arguments === undefined ? {} : params.arguments)
      send(id, {
        result: {
          isError: 'success' in data && !data.success,
          content:
            'image' in data && Buffer.isBuffer(data.image)
              ? [
                  { type: 'text', text: JSON.stringify(data.metadata) },
                  { type: 'image', mimeType: 'image/png', data: data.image.toString('base64') },
                  ...(data.passes ?? []).map((b) => ({
                    type: 'image',
                    mimeType: 'image/png',
                    data: b.toString('base64'),
                  })),
                ]
              : [{ type: 'text', text: JSON.stringify(data) }],
        },
      })
    } catch (e) {
      send(id, { result: { isError: true, content: [{ type: 'text', text: String(e) }] } })
    }
  } else send(id, { error: { code: -32601, message: 'Method not found' } })
}
