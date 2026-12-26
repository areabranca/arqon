import { declarations } from './source.js'
import { readReference } from './reference.js'
import { authoredIds } from './selective.js'
import type { Result } from './model.js'

type Point = [number, number, number]
interface Group {
  kind: string
  level: number
  ids: string[]
  indices: number[]
  ends: number[]
  xyz: number[]
}
const key = (a: Point, b: Point) => [a.slice(0, 2).join(), b.slice(0, 2).join()].sort().join('/')
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function along(a: Point, b: Point, p: Point) {
  return !cross(a, b, p) && (p[0] - a[0]) * (p[0] - b[0]) <= 0 && (p[1] - a[1]) * (p[1] - b[1]) <= 0
}
// A cap must reduce to one simple cycle. Reject separate islands and holes.
function cap(tris: Point[][], at: number) {
  const edges = new Map<string, [Point, Point]>()
  let area = 0,
    signed = 0
  for (const tri of tris) {
    if (!tri.every((p) => p[2] === at)) continue
    const n = cross(tri[0]!, tri[1]!, tri[2]!)
    area += Math.abs(n)
    signed += n
    tri.forEach((a, i) => {
      const b = tri[(i + 1) % 3]!,
        k = key(a, b)
      if (!edges.delete(k)) edges.set(k, [a, b])
    })
  }
  if (!area || Math.abs(signed) !== area || edges.size > 512) return
  const ring: Point[] = []
  let p = edges.values().next().value?.[0]
  if (!p) return
  while (edges.size) {
    ring.push(p)
    const edge = [...edges.values()].find((e) => e.some((x) => x.join() === p!.join()))
    if (!edge) return
    edges.delete(key(...edge))
    p = edge[0].join() === p.join() ? edge[1] : edge[0]
  }
  if (p.join() !== ring[0]!.join()) return
  const clean = ring.filter(
    (v, i) => !along(ring[(i + ring.length - 1) % ring.length]!, ring[(i + 1) % ring.length]!, v),
  )
  if (clean.length < 3 || clean.length > 256) return
  const sides = clean.map((a, i) => [a, clean[(i + 1) % clean.length]!] as const)
  if (Math.abs(sides.reduce((n, [a, b]) => n + cross([0, 0, 0], a, b), 0)) !== area) return
  return {
    area,
    sides,
    signature: sides
      .map(([a, b]) => key(a, b))
      .sort()
      .join('|'),
    ring: clean.map(([x, y]) => [x, y] as const),
  }
}
function prism(g: Group, i: number) {
  const start = g.ends[i - 1] ?? 0,
    end = g.ends[i]!
  if (end - start < 12 || end - start > 6000 || (end - start) % 3) return
  const points = g.indices
    .slice(start, end)
    .map((j) => [g.xyz[3 * j]!, -g.xyz[3 * j + 2]!, g.xyz[3 * j + 1]!] as Point)
  if (!points.every((p) => p.every(Number.isSafeInteger))) return
  for (const [plane, u, v, d] of [
    ['xy', 0, 1, 2],
    ['xz', 0, 2, 1],
    ['yz', 1, 2, 0],
  ] as const) {
    const depths = points.map((p) => p[d]),
      at = Math.min(...depths),
      hi = Math.max(...depths)
    if (hi === at || depths.some((n) => n !== at && n !== hi)) continue
    const tris: Point[][] = []
    for (let j = 0; j < points.length; j += 3)
      tris.push(points.slice(j, j + 3).map((p) => [p[u], p[v], p[d]]))
    const a = cap(tris, at),
      b = cap(tris, hi)
    if (!a || !b || a.signature !== b.signature || a.area !== b.area) continue
    const walls = tris.filter((t) => !t.every((p) => p[2] === t[0]![2]))
    if (!walls.every((t) => a.sides.some(([s, e]) => t.every((p) => along(s, e, p))))) continue
    const depth = hi - at
    if (
      !a.sides.every(
        ([s, e]) =>
          walls
            .filter((t) => t.every((p) => along(s, e, p)))
            .reduce((n, t) => {
              const [x, y, z] = t.map(
                (p) =>
                  [Math.abs(s[0] - e[0]) < Math.abs(s[1] - e[1]) ? p[1] : p[0], p[2], 0] as Point,
              )
              return n + Math.abs(cross(x!, y!, z!))
            }, 0) ===
          2 * depth * Math.max(Math.abs(s[0] - e[0]), Math.abs(s[1] - e[1])),
      )
    )
      continue
    return { plane, at, depth, ring: a.ring, volume: (a.area * depth) / 2e9 }
  }
}
export function proposeProfiles(
  source: string,
  reference: { digest: string; groups: Group[]; profileIds: string[] },
  compile: (s: string) => Result,
  exclude: string[] = [],
  includeBelow = false,
) {
  const link = readReference(source)
  if (!link || link.digest !== reference.digest) throw Error('Different IFC reference')
  const r = compile(source)
  if (!r.success) throw Error('Invalid source')
  const taken = authoredIds(r.model),
    allowed = new Set(reference.profileIds),
    skip = new Set(exclude)
  const rows: { floor: string; guid: string; plane: string; volume: number; baseMm: number }[] = []
  const inserts = new Map<string, string[]>()
  for (const g of reference.groups) {
    const f = r.model.floors[g.level]
    if (g.kind !== 'Wall' || !f?.construction || f.roofThickness) continue
    g.ids.forEach((guid, i) => {
      if (!allowed.has(guid) || taken.has(guid) || !/^[0-3][a-zA-Z0-9_$]{21}$/.test(guid)) return
      const shape = prism(g, i)
      if (!shape) return
      const { plane, at, depth, ring, volume } = shape
      const heights = plane === 'xy' ? [at, at + depth] : ring.map((p) => p[1])
      const baseMm = Math.min(...heights)
      const lower = r.model.floors[g.level - 1]
      const limit =
        includeBelow && lower
          ? Math.max(-1000, Math.round((lower.elevation - f.elevation) * 1000))
          : 0
      if (
        baseMm < limit ||
        Math.max(...heights) <= 0 ||
        Math.max(...heights) > Math.round(f.height * 1000)
      )
        return
      rows.push({ floor: f.name, guid, plane, volume, baseMm })
      taken.add(guid)
      if (skip.has(guid)) return
      const id = 'Profile' + guid.replaceAll('_', '_u').replaceAll('$', '_s')
      const line =
        '  form ' +
        id +
        ' { wall ' +
        plane +
        ' at ' +
        at +
        ' mm depth ' +
        depth +
        ' mm boundary [' +
        ring.map(([x, y]) => '(' + x + ' mm,' + y + ' mm)').join(',') +
        '] ifc "' +
        guid +
        '" }'
      if (!inserts.has(f.name)) inserts.set(f.name, [])
      inserts.get(f.name)!.push(line)
    })
  }
  let next = source
  for (const span of declarations(source)
    .filter((s) => s.kind === 'floor')
    .reverse()) {
    const lines = inserts.get(span.name)
    if (lines)
      next = next.slice(0, span.end - 1) + '\n' + lines.join('\n') + '\n' + next.slice(span.end - 1)
  }
  const checked = compile(next),
    selected = rows.filter((x) => !skip.has(x.guid))
  if (!checked.success) throw Error(checked.diagnostics[0]?.message ?? 'Invalid profile proposal')
  const volumes = new Map(
    checked.model.floors.flatMap((f) =>
      (f.forms ?? []).map((g) => [f.name + '.' + g.ifcId, g.volume] as const),
    ),
  )
  for (const row of selected)
    if (volumes.get(row.floor + '.' + row.guid) !== row.volume)
      throw Error('Changed profile volume')
  return { source, next, rows, selected, volume: selected.reduce((n, x) => n + x.volume, 0) }
}
