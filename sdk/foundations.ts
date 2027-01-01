import type { Model } from './model.js'
import { axes, crossings, type Crossing } from './foundation-geometry.js'
import { crawlspaces } from './crawlspace.js'
import { stormwater } from './stormwater.js'
import { axisRise, pipeDiameter } from './services.js'
type Point = [number, number, number]
export function foundations(m: Model) {
  const systems = m.routingMm?.foundations ?? []
  if (!systems.length) return []
  const hits: Crossing[] = []
  const add = (floor: string, id: string, a: Point, b: Point, r: number) =>
    hits.push(...crossings(m, floor, id, a, b, r))
  for (const space of crawlspaces(m)) for (const v of space.vents) hits.push(...v.crossings)
  const site=m.routingMm?.terrain
  if(site)for(const d of site.buried)for(const [i,b] of d.path.slice(1).entries())
    add(site.floor,'Buried/'+d.id,d.path[i]!,b,d.diameter/2)
  for (const n of stormwater(m))
    for (const p of n.pipes)
      add(
        n.floor,
        'Stormwater/' + n.spec.roof + '/' + (p.installation?.id ?? p.from + '_' + p.to),
        p.start,
        p.end,
        p.mm / 2 + (p.installation?.clearance ?? 0),
      )
  for (const s of m.routingMm?.ventilation ?? []) {
    const node = (id: string) => s.nodes.find((n) => n.id === id)!.point
    for (const d of s.ducts)
      add(
        s.floor,
        'Ventilation/' + s.id + '/' + d.id,
        node(d.from),
        node(d.to),
        Math.hypot(d.width, d.height ?? 0) / 2 + d.clearance,
      )
  }
  for (const f of m.floors)
    for (const d of f.members ?? []) {
      if (d.kind !== 'pipe' && d.kind !== 'duct') continue
      const rise = axisRise(d) * 1000
      const k = d.vertical ? 2 : d.alongX ? 0 : 1
      const size: Point = [d.width * 1000, d.depth * 1000, d.height * 1000]
      const a: Point = [d.x * 1000, d.y * 1000, d.elevation * 1000]
      const b: Point = [...a]
      for (const j of [0, 1, 2] as const)
        if (j === k) b[j] += size[j]
        else a[j] = b[j] = a[j] + size[j] / 2
      a[2] -= rise / 2
      b[2] += rise / 2
      const radius =
        d.kind === 'pipe'
          ? pipeDiameter(d) * 500
          : Math.hypot(...size.filter((_, idx) => idx !== k)) / 2
      add(f.name, f.name + '.' + d.id, a, b, radius + (d.insulation ?? 0) * 1000)
    }
  return systems.map((s) => {
    const members = s.members.map((h) => {
      const [k] = axes[h.axis]
      const lengthM = h.size[k] / 1000
      const matches = hits.filter((c) => c.system === s.id && c.host === h.id)
      const holes = s.openings
        .filter((o) => o.host === h.id)
        .map((o) => {
          const routes = [...new Set(matches.filter((c) => c.opening === o.id).map((c) => c.route))]
          const issues: string[] = []
          if (!routes.length) issues.push('unused')
          if (routes.length > 1) issues.push('shared')
          if (!o.sleeve) issues.push('missingSleeve')
          if (h.waterproof && !o.sealed) issues.push('sealReview')
          return {
            ...o,
            routes,
            issues,
            clearDiameter: o.diameter - 2 * o.sleeve,
            lengthM,
            voidM3: Math.PI * (o.diameter / 2000) ** 2 * lengthM,
          }
        })
      const grossM3 = (h.size[0] * h.size[1] * h.size[2]) / 1e9
      const netM3 = grossM3 - holes.reduce((n, o) => n + o.voidM3, 0)
      const overlaps = s.members
        .filter(
          (q) =>
            q !== h &&
            ([0, 1, 2] as const).every(
              (k) => h.at[k] < q.at[k] + q.size[k] && q.at[k] < h.at[k] + h.size[k],
            ),
        )
        .map((q) => q.id)
      return { ...h, holes, grossM3, netM3, overlaps, crossings: matches }
    })
    return {
      id: s.id,
      floor: s.floor,
      members,
      grossM3: members.reduce((n, h) => n + h.grossM3, 0),
      netM3: members.reduce((n, h) => n + h.netM3, 0),
    }
  })
}
