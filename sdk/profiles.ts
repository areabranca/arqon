import { wallIntersections } from './envelope.js'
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
  fitJunctions = false,
) {
  const link = readReference(source)
  if (!link || link.digest !== reference.digest) throw Error('Different IFC reference')
  const r = compile(source)
  if (!r.success) throw Error('Invalid source')
  const taken = authoredIds(r.model),
    allowed = new Set(reference.profileIds),
    skip = new Set(exclude)
  const rows: { floor: string; guid: string; plane: string; volume: number; baseMm: number }[] = []
  const generatedLines = new Map<string, string>()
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
      generatedLines.set(guid, line)
      if (!inserts.has(f.name)) inserts.set(f.name, [])
      inserts.get(f.name)!.push(line)
    })
  }
  const replacements = new Map<string, string>()
  function compose() {
    let next = source
    for (const span of declarations(source)
      .filter((s) => s.kind === 'floor')
      .reverse()) {
      const lines = inserts.get(span.name)
      if (lines)
        next =
          next.slice(0, span.end - 1) + '\n' + lines.join('\n') + '\n' + next.slice(span.end - 1)
    }
    if (replacements.size)
      for (const span of declarations(next).reverse()) {
        if (span.kind !== 'wall') continue
        const text = replacements.get(span.parent?.name + '.' + span.name)
        if (text !== undefined) next = next.slice(0, span.start) + text + next.slice(span.end)
      }
    return next
  }
  let next = compose()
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
  // Only refit generated profiles and unchanged compact imports with measured faces.
  const adjustments: { guid: string; kind: string; deltaM3: number }[] = []
  if (fitJunctions && selected.length) {
    const pairs = wallIntersections(checked.model)
    const generated = new Map(selected.map((row) => [row.guid, row]))
    const used = new Set<string>()
    for (const pair of pairs) {
      const [floor, id] = pair.a.split('.'),
        [other, second] = pair.b.split('.')
      if (floor !== other || pair.areaM2 > 0.0002) continue
      const f = checked.model.floors.find((v) => v.name === floor)!
      for (const [name, neighbor] of [
        [id, second],
        [second, id],
      ] as const) {
        const g = f.forms?.find((v) => v.id === name)
        if (!g?.ifcId || !generated.has(g.ifcId) || used.has(g.ifcId)) continue
        const adjacent = f.forms?.find((v) => v.id === neighbor)
        const w = f.walls.find((v) => v.id === neighbor)
        if (
          w?.ifcId &&
          !used.has(w.ifcId) &&
          !w.openings.length &&
          !w.joints.length &&
          !w.mitre &&
          !w.assembly &&
          Math.round(w.thickness * 1000) % 2 === 1 &&
          w.id === 'IfcW' + w.ifcId.replaceAll('_', '_u').replaceAll('$', '_s').slice(-12)
        ) {
          const guid = w.ifcId
          const group = reference.groups.find(
            (q) =>
              q.kind === 'Wall' &&
              q.level === checked.model.floors.indexOf(f) &&
              q.ids.includes(guid),
          )
          const original = group && prism(group, group.ids.indexOf(guid))
          const span = declarations(source).find(
            (s) => s.kind === 'wall' && s.parent?.name === floor && s.name === neighbor,
          )
          if (!span || !original || original.plane !== 'xy' || original.ring.length !== 4) continue
          const mm = (x: number) => Math.round(x * 1000) + ' mm'
          const point = (p: number[]) => '(' + p.map(mm).join(',') + ')'
          const compact =
            'wall ' +
            w.id +
            '{from' +
            point(w.from) +
            'to' +
            point(w.to) +
            'base ' +
            mm(w.baseOffset ?? 0) +
            ' height ' +
            mm(w.height) +
            ' thickness ' +
            mm(w.thickness) +
            ' ifc "' +
            guid +
            '"}'
          if (source.slice(span.start, span.end) !== compact) continue
          const k = w.from[0] === w.to[0] ? 0 : 1,
            j = k === 0 ? 1 : 0
          if (
            w.from[k] !== w.to[k] ||
            original.at !== Math.round((w.baseOffset ?? 0) * 1000) ||
            original.depth !== Math.round(w.height * 1000)
          )
            continue
          const ends = [w.from[j], w.to[j]].map((x) => Math.round(x * 1000))
          const sides = original.ring.map((p) => p[k])
          if (
            Math.max(...sides) - Math.min(...sides) !== Math.round(w.thickness * 1000) ||
            !original.ring.every(
              (p) =>
                ends.includes(p[j]) &&
                Math.abs(Math.abs(p[k] - w.from[k] * 1000) - w.thickness * 500) <= 0.500001,
            ) ||
            Math.abs(original.volume - w.height * w.thickness * Math.abs(w.from[j] - w.to[j])) >
              1e-8
          )
            continue
          replacements.set(floor + '.' + w.id, '')
          inserts
            .get(f.name)!
            .push(
              '  form ' +
                w.id +
                ' { wall xy at ' +
                original.at +
                ' mm depth ' +
                original.depth +
                ' mm boundary [' +
                original.ring.map(([x, y]) => '(' + x + ' mm,' + y + ' mm)').join(',') +
                '] ifc "' +
                guid +
                '" }',
            )
          used.add(guid)
          adjustments.push({ guid, kind: 'restore IFC faces', deltaM3: 0 })
          break
        }
        let ring = g.boundary.slice(),
          kind = ''
        if (g.plane === 'xy' && adjacent?.plane === 'xy' && pair.overlapM3 !== null) {
          // A rounded T point just inside a diagonal edge can be shared exactly.
          const common = (p: number[]) =>
            adjacent.boundary.some((q) => q[0] === p[0] && q[1] === p[1])
          for (let i = 0; i < ring.length && !kind; i++) {
            const a = ring[i]!,
              b = ring[(i + 1) % ring.length]!
            if (!common(a) && !common(b)) continue
            const dx = b[0] - a[0],
              dy = b[1] - a[1],
              length = Math.hypot(dx, dy)
            for (const p of adjacent.boundary) {
              const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length
              const offset = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / length
              if (along < 0.001 || along > length - 0.001 || offset < 1e-8 || offset > 0.0005)
                continue
              ring.splice(i + 1, 0, p)
              kind = 'shared vertex'
              break
            }
          }
        }
        if (!kind) continue
        const lines = inserts.get(f.name)!
        const index = lines.indexOf(generatedLines.get(g.ifcId)!)
        if (index < 0) continue
        lines[index] = lines[index]!.replace(
          /boundary \[.*?\]/,
          'boundary [' +
            ring
              .map(([x, y]) => '(' + Math.round(x * 1000) + ' mm,' + Math.round(y * 1000) + ' mm)')
              .join(',') +
            ']',
        )
        used.add(g.ifcId)
        adjustments.push({ guid: g.ifcId, kind, deltaM3: 0 })
        break
      }
    }
    if (adjustments.length) {
      next = compose()
      const revised = compile(next)
      if (!revised.success)
        throw Error(revised.diagnostics[0]?.message ?? 'Invalid fit. Disable junction adjustment.')
      const remaining = wallIntersections(revised.model)
      if (
        remaining.length !== pairs.length - adjustments.length ||
        remaining.some(
          (p) => !pairs.some((q) => p.a === q.a && p.b === q.b && p.areaM2 <= q.areaM2 + 1e-10),
        )
      )
        throw Error('Review unresolved junctions without adjustment.')
      for (const change of adjustments) {
        if (!generated.has(change.guid)) continue
        const row = generated.get(change.guid)!
        const g = revised.model.floors
          .find((f) => f.name === row.floor)!
          .forms!.find((g) => g.ifcId === row.guid)!
        change.deltaM3 = g.volume - row.volume
        if (change.deltaM3 > 1e-10 || change.deltaM3 < -0.001)
          throw Error('Excessive junction adjustment')
        row.volume = g.volume
      }
    }
  }
  return {
    source,
    next,
    rows,
    selected,
    adjustments,
    volume: selected.reduce((n, x) => n + x.volume, 0),
  }
}
