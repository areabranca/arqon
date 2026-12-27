import { readFileSync } from 'node:fs'
import { createCompiler } from './runtime.mjs'
import { normalize, levelSnapshot, readMapping, toArq } from './bridge.mjs'
const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
function model(source) {
  const r = compile(source)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics).slice(0, 800))
  return r.model
}
function mm(x) {
  const n = x * 1000
  if (!Number.isFinite(n) || Math.abs(n - Math.round(n)) > 1e-6) throw Error('Whole mm required')
  return Math.round(n)
}
function project(source) {
  const m = model(source),
    labels = readMapping(source),
    elements = [],
    warnings = new Set()
  for (const f of m.floors) {
    if (f.forms?.length || f.extraSlabs?.length || f.stair)
      throw Error('Unsupported forms, extra slabs or stairs on ' + f.name)
    const walls = f.walls.map((w) => ({ ...w, id: w.id.replace(/[^a-zA-Z0-9_]/g, '_') }))
    if (!f.construction && f.slab)
      warnings.add('Implicit floor slabs omitted. Room surfaces are included.')
    if (walls.length || (f.slab && f.construction)) {
      const floor = { ...f, walls, slab: f.construction ? f.slab : 0 }
      elements.push(
        ...levelSnapshot({ building: m.building, floors: [floor] }, f.name, source).elements,
      )
    }
    for (const item of [...f.rooms, ...(f.members ?? [])]) {
      const room = 'boundary' in item,
        id = room ? item.name : item.id,
        key = f.name + '.' + id
      if (
        room &&
        (item.boundary.length !== 4 ||
          !item.boundary.every(
            ([x, y]) =>
              [item.x, item.x + item.width].some((t) => mm(x) === mm(t)) &&
              [item.y, item.y + item.depth].some((t) => mm(y) === mm(t)),
          ))
      )
        throw Error('Non-rectangular room: ' + key)
      const z = mm(f.elevation) + (room ? 0 : mm(item.elevation))
      elements.push({
        kind: room ? 'room' : item.kind,
        id,
        externalId: labels.get(key)?.externalId ?? key,
        floor: f.name,
        elevation: mm(f.elevation),
        floorHeight: mm(f.height),
        min: [mm(item.x), mm(item.y), z],
        max: [mm(item.x + item.width), mm(item.y + item.depth), room ? z : z + mm(item.height)],
      })
    }
  }
  return {
    snapshot: { application: 'Blender', building: m.building, version: 1, unit: 'mm', elements },
    warnings: [...warnings],
  }
}
try {
  const input = readFileSync(0, 'utf8').replace(/^\uFEFF/, '')
  const mode = process.argv[2]
  const { snapshot, warnings } =
    mode === 'arq' ? project(input) : { snapshot: JSON.parse(input), warnings: [] }
  const s = normalize(snapshot)
  const { source } = toArq(s)
  if (mode === 'arq') {
    try {
      model(source)
    } catch {
      warnings.push('Preview only: this projection cannot be compiled as explicit geometry.')
    }
  } else model(source)
  process.stdout.write(JSON.stringify({ snapshot: s, source, warnings }))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
