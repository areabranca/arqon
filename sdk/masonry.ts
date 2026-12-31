import type { Model, Wall } from './model.js'
import type { Part } from './physical.js'
type Box = Pick<Part, 'x' | 'y' | 'z' | 'width' | 'depth' | 'height'>
type Unit = {
  kind: 'brick' | 'thermal'
  length: number
  height: number
  joint: number
  bond: 'running' | 'stack'
}
type Rule = (Unit | { kind: 'eps' | 'xps' | 'finish' } | { kind: 'air'; ventilated: boolean }) & {
  product?: string
}
type Spec = {
  host: string
  role: 'infill' | 'loadBearing'
  frame: string[]
  clearanceMm?: number
  faces?: Record<
    string,
    { layer: number; side: 'outer' | 'inner'; offsetMm: number; toleranceMm: number }
  >
  memberGapsMm?: Record<string, number>
  lintels?: Record<string, { beam: string; minBearingMm: number; maxGapMm: number }>
  materials: Record<string, Rule>
}
type Layer = {
  index: number
  material: string
  kind: Rule['kind']
  mm: number
  netM2: number
  volumeM3: number
  whole: number
  cut: number
  jointsM3: number
}
type Report = { spec: Spec; line: number; grossM2: number; layers: Layer[] }
type Geometry = { report: Report; gross: Box[]; net: Part[]; units: Part[]; frame: Part[] }
const walls = new WeakMap<Wall, Geometry>()
const reports = new WeakMap<Model, Report[]>()
export const masonry = (m: Model) => reports.get(m) ?? []
export const infill = (w: Wall) => walls.get(w)
const mm = (v: number) => Math.round(v * 1000)
const round = (v: number) => Number(v.toFixed(9))
const volume = (b: Box) => b.width * b.depth * b.height
function overlap(a: Box, b: Box) {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y),
    z = Math.max(a.z, b.z)
  const width = Math.min(a.x + a.width, b.x + b.width) - x,
    depth = Math.min(a.y + a.depth, b.y + b.depth) - y,
    height = Math.min(a.z + a.height, b.z + b.height) - z
  if (width > 0 && depth > 0 && height > 0) return { x, y, z, width, depth, height }
}
// Partition the remainder along one axis at a time. Subsequent cutters only see
// surviving material, even at overlapping column heads and beam ends.
function subtract(boxes: Box[], cutters: Box[]) {
  for (const b of cutters) {
    boxes = boxes.flatMap((a) => {
      const c = overlap(a, b)
      if (!c) return [a]
      const x = c.x + c.width,
        y = c.y + c.depth,
        z = c.z + c.height
      return [
        { ...a, width: c.x - a.x },
        { ...a, x, width: a.x + a.width - x },
        { ...a, x: c.x, width: c.width, depth: c.y - a.y },
        { ...a, x: c.x, width: c.width, y, depth: a.y + a.depth - y },
        { ...c, z: a.z, height: c.z - a.z },
        { ...c, z, height: a.z + a.height - z },
      ].filter((p) => volume(p) > 0)
    })
    if (boxes.length > 4096) throw Error('Too many intersections')
  }
  return boxes
}
function modulate(
  u: Unit,
  layer: Box,
  boxes: Box[],
  parts: Part[],
  base: Part,
  budget: { left: number },
) {
  const dx = u.length + u.joint,
    dz = u.height + u.joint
  const cells = new Map<string, number>()
  for (const b of boxes) {
    for (let row = Math.floor(b.z / dz); row * dz < b.z + b.height; row++) {
      const shift = u.bond === 'running' && row % 2 ? dx / 2 : 0
      for (let col = Math.floor((b.x + shift) / dx); col * dx - shift < b.x + b.width; col++) {
        if (--budget.left < 0) throw Error('Masonry limit (30000 cell intersections)')
        const c = overlap(b, {
          ...layer,
          x: col * dx - shift,
          z: row * dz,
          width: u.length,
          height: u.height,
        })
        if (!c) continue
        const key = row + '/' + col
        cells.set(key, (cells.get(key) ?? 0) + volume(c))
        parts.push({ ...base, ...c })
      }
    }
  }
  const whole = [...cells.values()].filter((v) => v === u.length * u.height * layer.depth).length
  return {
    whole,
    cut: cells.size - whole,
    jointsM3: round(
      (boxes.reduce((s, b) => s + volume(b), 0) - [...cells.values()].reduce((s, v) => s + v, 0)) /
        1e9,
    ),
  }
}
function check(spec: Spec) {
  if (
    !spec ||
    typeof spec.host !== 'string' ||
    !['loadBearing', 'infill'].includes(spec.role) ||
    !Array.isArray(spec.frame) ||
    new Set(spec.frame).size !== spec.frame.length ||
    Boolean(spec.frame.length) !== (spec.role === 'infill') ||
    (spec.clearanceMm !== undefined &&
      (!Number.isInteger(spec.clearanceMm) ||
        spec.clearanceMm < 0 ||
        spec.clearanceMm > 500 ||
        (!spec.frame.length && spec.clearanceMm > 0))) ||
    !spec.materials ||
    typeof spec.materials !== 'object' ||
    Array.isArray(spec.materials)
  )
    throw Error('Expected host, role, frame (empty for loadBearing) and materials')
  for (const [name, r] of Object.entries(spec.materials)) {
    if (
      !r ||
      !['brick', 'thermal', 'air', 'eps', 'xps', 'finish'].includes(r.kind) ||
      (r.product !== undefined && typeof r.product !== 'string') ||
      (r.kind === 'air' && typeof r.ventilated !== 'boolean') ||
      ((r.kind === 'brick' || r.kind === 'thermal') &&
        (![r.length, r.height, r.joint].every((n) => Number.isInteger(n) && n >= 0 && n <= 5000) ||
          !r.length ||
          !r.height ||
          !['running', 'stack'].includes(r.bond)))
    )
      throw Error('Invalid masonry rule for ' + name)
  }
}
export function attachMasonry(m: Model, source: string) {
  const rows: Report[] = [],
    budget = { left: 30000 }
  for (const [i, text] of source.split('\n').entries()) {
    const match = text.match(/^\s*\/\/\s*@masonry\b(.*)$/)
    if (!match) continue
    try {
      const spec: Spec = JSON.parse(match[1]!)
      check(spec)
      const [floor, id] = spec.host.split('/')
      const f = m.floors.find((q) => q.name === floor),
        w = f?.walls.find((q) => q.id === id)
      const a = m.assemblies.find((q) => q.id === w?.assembly)
      if (
        !f ||
        !w ||
        !a ||
        spec.host !== floor + '/' + id ||
        walls.has(w) ||
        w.mitre ||
        w.sides.length !== 1 ||
        !/[.](north|south|east|west)$/.test(w.sides[0]!) ||
        w.start !== w.solidStart ||
        w.end !== w.solidEnd
      )
        throw Error('Expected unique straight exterior assembly wall without mitres or extensions')
      const gross: Box[] = [],
        net: Part[] = [],
        units: Part[] = [],
        frame: Part[] = []
      const wall = {
        x: 0,
        y: 0,
        z: 0,
        width: mm(w.end - w.start),
        depth: mm(w.thickness),
        height: mm(w.height),
      }
      const openings = w.openings.map((o) => ({
        ...wall,
        x: mm(o.offset),
        width: mm(o.width),
        z: mm(o.sill),
        height: mm(o.height),
      }))
      // IFC retains its own relational sill void. Only cut net stock here.
      const beds = (f.sills ?? []).filter((s) => s.wall === id && s.embedded)
      for (const bed of beds)
        openings.push({
          ...wall,
          x: mm(bed.offset),
          width: mm(bed.width),
          z: mm(bed.top - bed.thickness),
          height: mm(bed.thickness),
        })
      const sign = /[.](north|east)$/.test(w.sides[0]!) ? -1 : 1,
        outer = w.axis - (sign * w.thickness) / 2
      // The base compiler reserves a full-depth opening. Only the actual
      // intersection of the box and each assembly layer is removed here.
      const recesses = (f.shutters ?? []).filter((s) => s.wall === id && s.mount === 'wall')
      for (const s of recesses) {
        const o = w.openings.find((o) => o.id === s.host)!
        const flip = w.alongX ? sign : -sign
        openings.push({
          x: mm(o.offset),
          y: Math.round((wall.depth - mm(s.boxDepth)) / 2 + flip * s.boxOffset * 1000),
          z: mm(o.sill + o.height),
          width: mm(s.width),
          depth: mm(s.boxDepth),
          height: mm(s.boxHeight),
        })
      }
      for (const p of f.members ?? []) {
        if (!['column', 'beam', 'deck'].includes(p.kind)) continue
        const along = w.alongX ? p.x : p.y,
          across = w.alongX ? p.y : p.x,
          d = w.alongX ? p.depth : p.width
        const b = overlap(wall, {
          x: mm(along - w.start),
          width: mm(w.alongX ? p.width : p.depth),
          y: mm(sign * (across - outer) + (sign < 0 ? -d : 0)),
          depth: mm(d),
          z: mm(p.elevation - (w.baseOffset ?? 0)),
          height: mm(p.height),
        })
        if (!b) continue
        if (!spec.frame.includes(p.id)) throw Error('Undeclared intersection with ' + p.id)
        const clash = openings.findIndex((o) => overlap(o, b))
        if (clash >= 0)
          throw Error(
            (w.openings[clash]?.id ??
              beds[clash - w.openings.length]?.id ??
              recesses[clash - w.openings.length - beds.length]!.id) +
              ' intersects ' +
              p.id,
          )
        frame.push({ ...b, kind: p.id, phase: 0, color: '#889392' })
      }
      for (const name of spec.frame)
        if (!frame.some((p) => p.kind === name)) throw Error('Missing or detached member ' + name)
      for (const dict of [spec.memberGapsMm, spec.lintels, spec.faces])
        if (dict !== undefined && (!dict || Array.isArray(dict) || typeof dict !== 'object'))
          throw Error('Expected keyed junction details')
      for (const [member, face] of Object.entries(spec.faces ?? {})) {
        if (
          !spec.frame.includes(member) ||
          !face ||
          !Number.isInteger(face.layer) ||
          face.layer < 1 ||
          face.layer > a.layers.length ||
          !['inner', 'outer'].includes(face.side) ||
          !Number.isSafeInteger(face.offsetMm) ||
          !Number.isSafeInteger(face.toleranceMm) ||
          face.toleranceMm < 0
        )
          throw Error('Invalid face reference for ' + member)
      }
      for (const [member, gap] of Object.entries(spec.memberGapsMm ?? {}))
        if (!spec.frame.includes(member) || !Number.isInteger(gap) || gap < 0 || gap > 500)
          throw Error('Invalid clearance for ' + member)
      for (const [name, rule] of Object.entries(spec.lintels ?? {})) {
        const o = w.openings.find((o) => o.id === name)
        const beam = frame.find((b) => b.kind === rule?.beam)
        if (
          !o ||
          !beam ||
          !f.members?.some((p) => p.kind === 'beam' && p.id === rule.beam) ||
          ![rule.minBearingMm, rule.maxGapMm].every((n) => Number.isSafeInteger(n) && n >= 0) ||
          beam.z < mm(o.sill + o.height) ||
          beam.x >= mm(o.offset + o.width) ||
          beam.x + beam.width <= mm(o.offset)
        )
          throw Error('Invalid lintel or opening ' + name)
      }
      const clearance = frame.map((b) => {
        const gap =
          (spec.memberGapsMm && Object.hasOwn(spec.memberGapsMm, b.kind)
            ? spec.memberGapsMm[b.kind]
            : spec.clearanceMm) ?? 0
        return {
          ...b,
          x: b.x - gap,
          z: b.z - gap,
          width: b.width + 2 * gap,
          height: b.height + 2 * gap,
        }
      })
      const report: Report = {
        spec,
        line: i + 1,
        grossM2: (wall.width * wall.height) / 1e6,
        layers: [],
      }
      let y = 0
      const quantities: Model['quantities'] = []
      for (const [index, l] of a.layers.entries()) {
        const material = l.material,
          r: Rule = Object.hasOwn(spec.materials, material)
            ? spec.materials[material]!
            : { kind: 'finish' }
        const layer = { ...wall, y, depth: mm(l.thickness) }
        if (layer.depth <= 0) throw Error('Minimum layer 1 mm')
        y += layer.depth
        const stock = subtract(
            [layer],
            r.kind === 'brick' || r.kind === 'thermal' ? clearance : frame,
          ),
          boxes = subtract(stock, openings)
        const volumeM3 = round(boxes.reduce((s, b) => s + volume(b), 0) / 1e9),
          netM2 = round((volumeM3 * 1000) / layer.depth)
        const stats = {
          index,
          material,
          kind: r.kind,
          mm: layer.depth,
          netM2,
          volumeM3,
          whole: 0,
          cut: 0,
          jointsM3: 0,
        }
        report.layers.push(stats)
        if (r.kind === 'air') continue
        const mat = m.materials.find((t) => t.id === material)!
        const phase =
          r.kind === 'finish'
            ? 3
            : r.kind === 'eps' || r.kind === 'xps'
              ? 2
              : spec.role === 'infill'
                ? 1
                : 0
        const base = { ...layer, phase, kind: material, color: mat.color }
        gross.push(...stock)
        const pieces = boxes.map((b) => ({ ...base, ...b }))
        net.push(...pieces)
        if (r.kind === 'brick' || r.kind === 'thermal')
          Object.assign(stats, modulate(r, layer, boxes, units, base, budget))
        else units.push(...pieces)
        quantities.push({
          floor: f.name,
          kind: 'wall',
          source: w.id,
          material,
          area: netM2,
          volume: volumeM3,
          mass: mat.density == null ? null : round(volumeM3 * mat.density),
          cost:
            mat.price == null ? null : round(mat.price * (mat.unit === 'm3' ? volumeM3 : netM2)),
        })
      }
      if (
        y !== wall.depth ||
        !report.layers.some((r) => ['brick', 'thermal'].includes(r.kind) && r.volumeM3 > 0)
      )
        throw Error('Expected whole millimetres and a non-empty brick or thermal leaf')
      m.quantities = m.quantities
        .filter((q) => q.kind !== 'wall' || q.floor !== floor || q.source !== id)
        .concat(quantities)
      walls.set(w, { report, gross, net, units, frame })
      rows.push(report)
    } catch (e) {
      throw Error('@masonry at line ' + (i + 1) + ' · ' + String(e))
    }
  }
  if (rows.length) reports.set(m, rows)
}
