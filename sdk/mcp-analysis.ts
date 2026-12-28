import {
  billChapters,
  billOfQuantities,
  compileProject,
  findClashes,
  revision,
  versions,
  type Model,
  type ProjectFiles,
  listedSlabs,
} from './index.js'
import { readFile } from 'node:fs/promises'
const string = { type: 'string', minLength: 1 }
const filename = /^[A-Za-z0-9_][A-Za-z0-9_. -]*\.[aA][rR][qQ]$/
const project = {
  type: 'object',
  additionalProperties: false,
  required: ['entry', 'files'],
  properties: {
    entry: { ...string, pattern: filename.source },
    files: {
      type: 'object',
      minProperties: 1,
      maxProperties: 128,
      propertyNames: { pattern: filename.source },
      additionalProperties: { type: 'string' },
    },
  },
  description:
    'Explicit sibling .arq texts keyed by filename including entry. No paths. Up to 256 KiB.',
}
const paging = {
  offset: { type: 'integer', minimum: 0 },
  limit: { type: 'integer', minimum: 1, maximum: 100 },
  floor: string,
}
const reports = [
  ['inspect_project', 'Compile and list dependencies, project revision and storey areas.', {}],
  [
    'query_elements',
    'List compiled elements by exact floor-qualified id, floor or kind.',
    { ...paging, id: string, kind: string },
  ],
  [
    'get_quantities',
    'Bill by floor and chapter. Subtotal covers all filtered rows with prices.',
    { ...paging, chapter: { ...string, enum: billChapters } },
  ],
  [
    'check_clashes',
    'Check service and structural envelopes by floor or qualified service ID.',
    { ...paging, service: string },
  ],
  [
    'compare_projects',
    'Compare a second complete project against the base by room area, costs and clash IDs.',
    { alternative: project },
  ],
] as const
export function analysisTools(plugin: boolean) {
  return reports.map(([name, description, fields]) => ({
    name,
    description,
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        project,
        expectedRevision: { type: 'string', pattern: '^[a-f0-9]{64}$' },
        ...fields,
      },
      required: [
        ...(plugin ? ['project'] : []),
        ...(name === 'compare_projects' ? ['alternative'] : []),
      ],
    },
  }))
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function validate(value: unknown): ProjectFiles {
  if (
    !record(value) ||
    Object.keys(value).length !== 2 ||
    typeof value.entry !== 'string' ||
    !filename.test(value.entry) ||
    !record(value.files)
  )
    throw Error('Expected entry and files')
  const files = Object.entries(value.files)
  if (files.length > 128) throw Error('Maximum 128 files')
  let size = 0
  for (const [name, text] of files) {
    if (!filename.test(name) || typeof text !== 'string') throw Error('Invalid sibling file')
    size += Buffer.byteLength(text)
    if (size > versions.maxBytes) throw Error('Maximum 256 KiB of source')
  }
  return value as unknown as ProjectFiles
}
async function inspect(input: unknown) {
  const data = validate(input)
  const { entry, files } = data
  const names = Object.keys(files).sort()
  const hash = await revision(JSON.stringify([entry, names.map((name) => [name, files[name]])]))
  const { result, diagnostics, dependencies, imports } = compileProject(data)
  const meta = {
    projectRevision: hash,
    entry,
    dependencies,
    imports,
    unused: names.filter((n) => n !== entry && !dependencies.includes(n)),
  }
  if (!result.success) return { success: false as const, ...meta, diagnostics }
  return { success: true as const, ...meta, model: result.model }
}
const round = (v: number, d = 2) => Number(v.toFixed(d))
function areas(model: Model) {
  return model.floors.map((f) => ({
    floor: f.name,
    roomAreaM2: round(
      f.rooms.reduce((n, r) => n + (r.kind === 'room' ? r.area : 0), 0),
      6,
    ),
  }))
}
function costs(rows: ReturnType<typeof billOfQuantities>) {
  return {
    pricedEUR: round(rows.reduce((n, r) => n + (r.costEUR ?? 0), 0)),
    unpricedRows: rows.filter((r) => r.costEUR === null).length,
  }
}
function summary(model: Model) {
  const floors = areas(model)
  return {
    floors,
    roomAreaM2: round(
      floors.reduce((n, r) => n + r.roomAreaM2, 0),
      6,
    ),
    ...costs(billOfQuantities(model)),
    clashes: findClashes(model).map((c) => c.id),
  }
}
function elements(model: Model) {
  const rows: { id: string; kind: string; element: unknown }[] = []
  for (const f of model.floors) {
    const add = (id: string, kind: string, element: unknown) =>
      rows.push({ id: f.name + '.' + id, kind, element })
    for (const r of f.rooms) add(r.name, r.kind, r)
    for (const w of f.walls) {
      add(w.id, 'wall', w)
      for (const o of w.openings) add(o.id, o.kind, { ...o, host: f.name + '.' + w.id })
    }
    for (const s of listedSlabs(f)) add(s.id, 'slab', s)
    for (const m of f.members ?? []) add(m.id, m.kind, m)
    if (f.stair) add(f.stair.id, 'stair', f.stair)
    const extra = {
      forms: 'form',
      ceilings: 'ceiling',
      underfloor: 'underfloor',
      tiling: 'tiling',
      shutters: 'shutter',
      sills: 'sill',
      slats: 'slats',
    }
    for (const key of Object.keys(extra) as (keyof typeof extra)[])
      for (const item of f[key] ?? []) add(item.id, extra[key], item)
  }
  return rows
}
export async function analyze(name: string, args: Record<string, unknown>, file?: string) {
  const tool = analysisTools(file === undefined).find((t) => t.name === name)
  if (!tool) throw Error('Unknown report')
  for (const key of tool.inputSchema.required)
    if (!Object.hasOwn(args, key)) throw Error('Missing ' + key)
  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(tool.inputSchema.properties, key)) throw Error('Unknown argument ' + key)
    if (key === 'limit' || key === 'offset') {
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < 0 ||
        (key === 'limit' && (value < 1 || value > 100))
      )
        throw Error('Invalid ' + key)
    } else if (key !== 'project' && key !== 'alternative' && (typeof value !== 'string' || !value))
      throw Error('Invalid ' + key)
  }
  const base = await inspect(
    Object.hasOwn(args, 'project')
      ? args.project
      : { entry: 'main.arq', files: { 'main.arq': await readFile(file!, 'utf8') } },
  )
  if (!base.success) return base
  const { model, ...meta } = base
  if (args.expectedRevision !== undefined && args.expectedRevision !== base.projectRevision)
    throw Error('Stale project revision')
  if (name === 'inspect_project') return { ...meta, floors: areas(model) }
  if (name === 'compare_projects') {
    const other = await inspect(args.alternative)
    if (!other.success) return { ...other, side: 'alternative' }
    const before = summary(model),
      after = summary(other.model)
    const left = new Set(before.clashes),
      right = new Set(after.clashes)
    return {
      projectRevision: base.projectRevision,
      alternativeRevision: other.projectRevision,
      before,
      after,
      completePricing: !before.unpricedRows && !after.unpricedRows,
      delta: {
        roomAreaM2: round(after.roomAreaM2 - before.roomAreaM2, 6),
        pricedEUR: round(after.pricedEUR - before.pricedEUR),
        addedClashes: after.clashes.filter((id) => !left.has(id)),
        removedClashes: before.clashes.filter((id) => !right.has(id)),
      },
    }
  }
  const { floor, chapter, id, kind, service } = args
  if (floor !== undefined && !model.floors.some((f) => f.name === floor))
    throw Error('Unknown floor')
  const offset = (args.offset ?? 0) as number,
    limit = (args.limit ?? 50) as number
  function page(rows: unknown[]) {
    return {
      projectRevision: base.projectRevision,
      total: rows.length,
      offset,
      rows: rows.slice(offset, offset + limit),
    }
  }
  if (name === 'get_quantities') {
    if (chapter !== undefined && !billChapters.some((c) => c === chapter))
      throw Error('Unknown chapter')
    const rows = billOfQuantities(model).filter(
      (r) => (!floor || r.floor === floor) && (!chapter || r.chapter === chapter),
    )
    return { ...page(rows), ...costs(rows) }
  }
  if (name === 'check_clashes')
    return page(
      findClashes(model).filter(
        (c) => (!floor || floor === c.floor) && (!service || service === c.service),
      ),
    )
  return page(
    elements(model).filter(
      (e) =>
        (!floor || e.id.startsWith(floor + '.')) &&
        (!kind || kind === e.kind) &&
        (!id || id === e.id),
    ),
  )
}
