import {grade as terrainGrade, levelShift} from './terrain-grid.js'
import { crossings, type Crossing } from './foundation-geometry.js'
import type { Model } from './model.js'
import { pipe, stormwater } from './stormwater.js'
import { reviewRoute } from './route-review.js'
type Point = [number, number, number]
export function crawlspaces(m: Model) {
  return (m.routingMm?.crawlspaces ?? []).map((space) => {
    const { id, floor, grade, ground } = space
    const f = m.floors.find((q) => q.name === floor)!
    const underside = -Math.round(f.slab * 1000),
      height = underside - ground,
      mid = (ground + underside) / 2
    const rain = stormwater(m)
      .filter((n) => n.floor === floor)
      .flatMap((n) => n.pipes)
    const vents = space.vents.map((v) => {
      const zone = space.zones.find((q) => q.id === v.from)!
      const j = v.side === 'west' || v.side === 'east' ? 0 : 1,
        sign = v.side === 'west' || v.side === 'south' ? -1 : 1
      const edge = zone.at[j] + (sign > 0 ? zone.size[j] : 0),
        axis = zone.at[1 - j]! + v.offset
      const at = (d: number, z = mid): Point =>
        j === 0 ? [edge + sign * d, axis, z] : [axis, edge + sign * d, z]
      const radius = v.diameter / 2
      const wall = f.walls.find(
        (w) =>
          w.alongX === (j === 1) &&
          Math.abs(w.axis * 1000 - edge) < 1 &&
          axis >= w.start * 1000 &&
          axis <= w.end * 1000,
      )
      let reach = Math.max(200, (wall?.thickness ?? 0) * 500 + radius + 30)
      // Cross both faces even when the divider is thicker than the schematic stub.
      for (const system of m.routingMm?.foundations ?? []) {
        if (system.floor !== floor) continue
        for (const h of system.members) {
          const u = j === 0 ? 1 : 0
          if (h.axis !== (j === 0 ? 'x' : 'y') ||
              edge < h.at[j] || edge > h.at[j] + h.size[j] ||
              axis < h.at[u] || axis > h.at[u] + h.size[u] ||
              mid < h.at[2] || mid > h.at[2] + h.size[2]) continue
          reach = Math.max(reach, Math.max(edge - h.at[j], h.at[j] + h.size[j] - edge) + radius + 30)
        }
      }
      const start = at(-reach),
        end = at(v.mode === 'embedded' ? 0 : reach)
      const path: Point[] = [start, end]
      if (v.top !== null) path.push([end[0], end[1], v.top])
      const grid=m.routingMm?.terrain
      const surface=grid && !v.to ? terrainGrade(grid,end[0],end[1]) : null
      const proposedGrade=grid && surface!==null ? surface+levelShift(m,grid.floor,floor):null
      const localGrade = proposedGrade ?? v.localGrade ?? grade
      const buried = !v.to && (v.top ?? mid) - radius <= localGrade
      const contacts: Crossing[] = []
      const checks = new Set<string>()
      if (v.blocked) checks.add('blocked')
      if (buried) checks.add('grade')
      if(grid&&!v.to&&surface===null)checks.add('outsideTerrain')
      if (!v.to) checks.add('waterproofing')
      if (v.mode === 'embedded' && (!wall || v.host !== floor + '/' + wall.id)) checks.add('host')
      const world = ([x, y, z]: Point): Point => [x, y, z + f.elevation * 1000]
      let lengthM = 0
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!,
          b = path[i]!
        for (const hit of crossings(m, floor, 'Crawlspace/' + id + '/' + v.id, a, b, radius)) {
          contacts.push(hit)
          if (hit.status !== 'fits') checks.add('foundation · ' + hit.host + ' · ' + hit.status)
        }
        lengthM += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1000
        const mode = i === 2 ? (v.mode === 'embedded' ? 'embedded' : 'external') : 'unspecified'
        const run = reviewRoute(
          m,
          { ...v, mode, to: v.to ?? 'outside', clearance: 0 },
          world(a),
          world(b),
        )
        for (const issue of run.findings) checks.add(issue.code + ' · ' + issue.target)
        for (const p of rain)
          if (
            ([0, 1, 2] as const).every(
              (k) =>
                Math.max(Math.min(a[k], b[k]), Math.min(p.start[k], p.end[k])) <=
                Math.min(Math.max(a[k], b[k]), Math.max(p.start[k], p.end[k])) + radius + p.mm / 2,
            )
          )
            checks.add('rain · ' + (p.installation?.id ?? p.from))
      }
      return {
        ...v,
        path,
        lengthM,
        checks: [...checks],
        localGrade,
        proposedGrade,
        crossings: contacts,
        open: !buried && !v.blocked && contacts.every((c) => c.status === 'fits'),
        areaCm2: (Math.PI * radius ** 2) / 100,
      }
    })
    const zones = space.zones.map((z) => {
      const reached = new Set([z.id])
      for (const key of reached)
        for (const v of vents)
          if (v.open && v.to) {
            if (v.from === key) reached.add(v.to)
            if (v.to === key) reached.add(v.from)
          }
      const exits = vents.filter((v) => v.open && !v.to && reached.has(v.from))
      const faces = new Set(exits.map((v) => v.side))
      const status = !exits.length
        ? 'isolated'
        : exits.length === 1
          ? 'single'
          : faces.size === 1
            ? 'sameSide'
            : 'multiple'
      return {
        ...z,
        status,
        reachable: [...reached],
        exits: exits.map((v) => v.id),
        volumeM3: (z.size[0] * z.size[1] * height) / 1e9,
      }
    })
    return {
      id,
      floor,
      grade,
      ground,
      underside,
      height,
      zones,
      vents,
      volumeM3: zones.reduce((s, z) => s + z.volumeM3, 0),
    }
  })
}
export function crawlDucts(space: ReturnType<typeof crawlspaces>[number]) {
  return space.vents.flatMap((v) =>
    v.path.slice(1).map((b, i) => ({ vent: v, index: i, mesh: pipe(v.path[i]!, b, v.diameter) })),
  )
}
