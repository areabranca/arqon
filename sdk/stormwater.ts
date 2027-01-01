import { reviewRoute } from './route-review.js'
import { stormSpec } from './native-routing.js'
import { chambers, checkObstacles, type BoxSpec } from './chambers.js'
import { catchments } from './catchments.js'
import { formMesh } from './forms.js'
import type { Model } from './model.js'

type Point = [number, number, number]
type Kind = 'gully' | 'trap' | 'bend' | 'chamber' | 'outfall' | 'overflow'
type Node = { id: string; kind: Kind | 'inlet'; point: Point; protects?: number }
export type StormSpec = {
  boxes?: BoxSpec[]
  roof: string
  nodes: [string, Kind, number, number, number, number?][]
  links: [string, string, number][]
  blocked?: string[]
  rain?: number | undefined
}
type Mesh = ReturnType<typeof formMesh>
type Study = ReturnType<typeof catchments>[number]
const round = (x: number) => +x.toFixed(8)
const valid = (x: number) => Number.isSafeInteger(x) && Math.abs(x) <= 1000000
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
// Nominal coordination envelopes, centred on the authored axes.
export function pipe(a: Point, b: Point, diameter: number, height?:number|null): Mesh {
  const length = distance(a, b)
  const [x, y, z] = b.map((v, i) => (v - a[i]!) / length) as Point
  const h = Math.hypot(x, y)
  const [u, v] = h ? [-y / h, x / h] : [1, 0]
  const mesh = formMesh({
    id: 'Pipe',
    role: 'solid',
    plane: 'xy',
    shift: [0, 0],
    at: 0,
    depth: length / 1000,
    volume: 0,
    cuts: [],
    boundary: height ? [[-diameter/2000,-height/2000],[diameter/2000,-height/2000],[diameter/2000,height/2000],[-diameter/2000,height/2000]] : Array.from({ length: 16 }, (_, i) => [
      (diameter / 2000) * Math.cos((i * Math.PI) / 8),
      (diameter / 2000) * Math.sin((i * Math.PI) / 8),
    ]),
  })
  mesh.vertices = mesh.vertices.map(([s, t, w]) => [
    a[0] / 1000 + s * u - t * z * v + w * x,
    a[1] / 1000 + s * v + t * z * u + w * y,
    a[2] / 1000 + t * (x * v - y * u) + w * z,
  ])
  return mesh
}
export function box(p: Point, size: number) {
  const [x, y, z] = p.map((n) => n / 1000) as Point,
    r = size / 2
  return formMesh({
    id: 'Box',
    role: 'solid',
    at: z - r,
    depth: size,
    plane: 'xy',
    shift: [0, 0],
    cuts: [],
    volume: 0,
    boundary: [
      [x - r, y - r],
      [x + r, y - r],
      [x + r, y + r],
      [x - r, y + r],
    ],
  })
}
function inside(p: Point, poly: Point[]) {
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]!
    return (b[0] - a[0]) * (p[1] / 1000 - a[1]) - (b[1] - a[1]) * (p[0] / 1000 - a[0]) >= -1e-9
  })
}
function build(m: Model, spec: StormSpec, c: Study, line: number) {
  const { nodes, links, blocked = [], rain } = spec
  if (
    Object.keys(spec).some(
      (k) => !['roof', 'nodes', 'links', 'boxes', 'blocked', 'rain'].includes(k),
    ) ||
    !Array.isArray(nodes) ||
    !Array.isArray(links) ||
    nodes.length > 256 ||
    links.length > 384 ||
    !Array.isArray(blocked) ||
    (rain !== undefined && (!Number.isFinite(rain) || rain < 0 || rain > 10000))
  )
    throw Error('Check network fields, limits and rainfall')
  const byId = new Map<string, Node>(),
    backup = new Map<number, Node>()
  const issues: { code: string; at: string }[] = []
  function issue(code: string, at: string) {
    issues.push({ code, at })
  }
  for (const n of c.spec.outlets)
    byId.set('R' + n, { id: 'R' + n, kind: 'inlet', point: c.spec.points[n]! })
  const components: { id: string; kind: Kind; mesh: Mesh }[] = []
  for (const row of nodes) {
    if (!Array.isArray(row)) throw Error('Expected node tuple')
    const [id, kind, x, y, z, n] = row
    if (
      typeof id !== 'string' ||
      !/^[_A-Za-z]\w{0,47}$/.test(id) ||
      /^R\d+$/.test(id) ||
      byId.has(id) ||
      !['bend', 'chamber', 'trap', 'gully', 'outfall', 'overflow'].includes(kind) ||
      ![x, y, z].every(valid) ||
      row.length !== (kind === 'overflow' ? 6 : 5)
    )
      throw Error('Invalid or duplicate node')
    const node: Node = { id, kind, point: [x, y, z] }
    if (kind === 'overflow') {
      if (n === undefined || !c.spec.outlets.includes(n) || backup.has(n))
        throw Error('Expected one overflow per protected inlet')
      node.protects = n
      backup.set(n, node)
      const region = c.regions.find(
        (r) => r.target === 'outlet/' + n && inside(node.point, r.polygon),
      )
      if (!region) issue('outsideBasin', id)
      else {
        const p = c.planes[region.face]!,
          a = region.polygon[0]!
        const surface = 1000 * a[2] + p.dx * (x - 1000 * a[0]) + p.dy * (y - 1000 * a[1])
        if (z <= c.spec.points[n]![2] || z < surface - 0.001) issue('lowCrest', id)
      }
    }
    byId.set(id, node)
  }
  if (links.some((l) => !Array.isArray(l) || l.length !== 3))
    throw Error('Expected [from,to,diameter]')
  const drains = (m.routingMm?.foundations ?? []).flatMap(s=>s.floor!==c.spec.floor?[]:
    (s.perimeter??[]).filter(d=>d.network===spec.roof).map(drain=>({name:s.id+'/'+drain.id,drain})))
  const boxes = chambers(spec.boxes === undefined ? [] : spec.boxes, byId, links, issue, drains)
  for (const node of byId.values()) {
    const { id, kind } = node
    if (kind === 'bend' || kind === 'inlet') continue
    components.push({
      id,
      kind,
      mesh:
        boxes.find((q) => q.id === id)?.mesh ?? box(node.point, kind === 'chamber' ? 0.48 : 0.18),
    })
  }
  if (blocked.some((id) => !byId.has(id)) || new Set(blocked).size !== blocked.length)
    throw Error('Unknown or repeated blocked node')
  const outgoing = new Map<string, number>()
  const originZ = m.floors.find((f) => f.name === c.spec.floor)!.elevation * 1000
  const world = ([x, y, z]: Point): Point => [x, y, z + originZ]
  const network = m.routingMm?.networks.find((n) => n.roof === spec.roof && n.line === line)
  const pipes = links.map((link, index) => {
    if (!Array.isArray(link) || link.length !== 3) throw Error('Expected [from,to,diameter]')
    const [from, to, mm] = link,
      a = byId.get(from),
      b = byId.get(to)
    if (
      !a ||
      !b ||
      a.kind === 'outfall' ||
      b.kind === 'inlet' ||
      b.kind === 'gully' ||
      b.kind === 'overflow' ||
      outgoing.has(from) ||
      !Number.isInteger(mm) ||
      mm < 10 ||
      mm > 3000 ||
      distance(a.point, b.point) < 1
    )
      throw Error('Check pipe endpoints, unique direction, length and diameter')
    outgoing.set(from, index)
    const start = boxes.find((q) => q.id === from)?.ports.find((p) => p.out)?.point ?? a.point
    const end =
      boxes.find((q) => q.id === to)?.ports.find((p) => !p.out && p.other === from)?.point ??
      b.point
    if (
      distance(start, end) < 1 ||
      ((start !== a.point || end !== b.point) &&
        (end[0] - start[0]) * (b.point[0] - a.point[0]) +
          (end[1] - start[1]) * (b.point[1] - a.point[1]) <=
          0)
    )
      throw Error('No clear run between ports')
    const [x, y, z] = start,
      [u, v, w] = end,
      h = Math.hypot(x - u, y - v),
      drop = z - w
    const run = network?.pipes[index]
    if (drop <= 0) issue(drop ? 'backfall' : 'level', from)
    return {
      from,
      to,
      mm,
      kind: h ? 'collector' : 'downpipe',
      start,
      end,
      lengthM: round(distance(start, end) / 1000),
      dropMm: drop,
      slopePercent: h ? round((100 * drop) / h) : null,
      areaM2: 0,
      emergency: false,
      mesh: pipe(start, end, mm),
      installation: run ? reviewRoute(m, run, world(start), world(end)) : null,
    }
  })
  // One downstream edge per node permits deterministic merging without duplicating load.
  const checked = new Set<string>()
  for (const node of byId.values()) {
    if (node.kind !== 'outfall' && !outgoing.has(node.id)) issue('disconnected', node.id)
    const chain = new Set<string>()
    let id = node.id
    while (!checked.has(id) && outgoing.has(id)) {
      if (chain.has(id)) {
        issue('cycle', id)
        break
      }
      chain.add(id)
      id = pipes[outgoing.get(id)!]!.to
    }
    for (const v of chain) checked.add(v)
  }
  for (const id of blocked) issue('blocked', id)
  checkObstacles(m, c.spec.floor, boxes, pipes, issue)
  const invalid = new Set(issues.map((i) => i.at))
  function trace(id: string) {
    const path: string[] = [],
      seen = new Set<string>()
    let ok = true
    while (!seen.has(id)) {
      seen.add(id)
      path.push(id)
      if (invalid.has(id)) ok = false
      if (!outgoing.has(id)) return { path, ok: ok && byId.get(id)!.kind === 'outfall' }
      id = pipes[outgoing.get(id)!]!.to
    }
    return { path, ok: false }
  }
  const weighted = new Map<string, number>()
  const assigned = new Map<string, number>(),
    used = new Set<string>()
  const surfaces = boxes
    .filter((q) => q.kind === 'gully')
    .map((q) => ({ inlet: q.id, area: q.spec.areaM2!, n: -1 }))
  const routes = [
    ...c.spec.outlets.map((n) => ({
      inlet: 'R' + n,
      area: c.basins.find((b) => b.target === 'outlet/' + n)!.planM2,
      n,
    })),
    ...surfaces,
  ].map(({ n, inlet, area }) => {
    const primary = trace(inlet),
      alt = backup.get(n),
      overflow = alt ? trace(alt.id) : null
    if (overflow) {
      for (const id of overflow.path)
        if (outgoing.has(id)) pipes[outgoing.get(id)!]!.emergency = true
      if (
        overflow.path.some((id) => primary.path.includes(id) && byId.get(id)!.kind !== 'outfall')
      ) {
        issue('sharedRoute', alt!.id)
        overflow.ok = false
      }
    }
    for (const id of [...primary.path, ...(overflow?.path ?? [])]) used.add(id)
    const active = primary.ok ? primary : overflow?.ok ? overflow : null
    if (active) {
      for (const id of active.path) {
        const i = outgoing.get(id)
        if (i !== undefined) pipes[i]!.areaM2 = round(pipes[i]!.areaM2 + area)
      }
      const end = active.path.at(-1)!
      weighted.set(
        end,
        (weighted.get(end) ?? 0) +
          area * (boxes.find((b) => b.id === inlet)?.spec.coefficient ?? 1),
      )
      assigned.set(end, round((assigned.get(end) ?? 0) + area))
    } else issue('noRoute', inlet)
    return {
      inlet,
      areaM2: area,
      primary,
      overflow,
      via: primary.ok ? 'primary' : active ? 'overflow' : 'unserved',
    }
  })
  for (const id of byId.keys()) if (!used.has(id)) issue('orphan', id)
  const total = (via: string) =>
    round(routes.reduce((s, r) => s + (r.via === via ? r.areaM2 : 0), 0))
  const primaryM2 = total('primary'),
    overflowM2 = total('overflow'),
    unservedM2 = round(total('unserved') + c.unassignedM2)
  if (c.unassignedM2) issue('roofUnassigned', spec.roof)
  const outfalls = [...byId.values()]
    .filter((n) => n.kind === 'outfall')
    .map(({ id }) => {
      const areaM2 = assigned.get(id) ?? 0
      return {
        id,
        areaM2,
        rainLitresPerSecond:
          rain === undefined ? null : round(((weighted.get(id) ?? 0) * rain) / 3600),
      }
    })
  return {
    spec,
    line,
    floor: c.spec.floor,
    nodes: [...byId.values()],
    pipes,
    boxes,
    components,
    routes,
    outfalls,
    issues,
    transitions: pipes.flatMap((p) => {
      const next = pipes.find((q) => q.from === p.to)
      return p.installation &&
        next?.installation &&
        (p.installation.mode !== next.installation.mode ||
          p.installation.host !== next.installation.host)
        ? [{ node: p.to, from: p.installation.id, to: next.installation.id }]
        : []
    }),
    primaryM2,
    overflowM2,
    unservedM2,
  }
}
const cache = new WeakMap<Model, ReturnType<typeof build>[]>()
export const stormwater = (m: Model) => cache.get(m) ?? []
export function attachStormwater(m: Model, source: string) {
  const studies: ReturnType<typeof build>[] = []
  const rows = source.split(/\r?\n/).flatMap((text, i) => {
    const match = text.match(/^\s*\/\/\s*@stormwater\b(.*)$/)
    return match ? [{ i, read: (): StormSpec => JSON.parse(match[1]!) }] : []
  })
  for (const n of m.routingMm?.networks ?? [])
    rows.push({ i: n.line - 1, read: () => stormSpec(n) })
  for (const { i, read } of rows) {
    try {
      const spec = read()
      const c = catchments(m).find((r) => r.spec.id === spec?.roof)
      if (!c || studies.some((r) => r.spec.roof === spec.roof))
        throw Error('Expected one network per existing catchment roof')
      const study = build(m, spec, c, i + 1)
      if (
        study.boxes.some(
          (b) =>
            b.spec.basin && studies.some((s) => s.boxes.some((q) => q.spec.basin === b.spec.basin)),
        )
      )
        throw Error('Repeated surface basin')
      studies.push(study)
    } catch (e) {
      throw Error(
        '@stormwater at line ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : String(e)),
      )
    }
  }
  cache.set(m, studies)
}
