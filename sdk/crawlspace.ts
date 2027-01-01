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
      const reach = Math.max(200, (wall?.thickness ?? 0) * 500 + radius + 30)
      const start = at(-reach),
        end = at(v.mode === 'embedded' ? 0 : reach)
      const path: Point[] = [start, end]
      if (v.top !== null) path.push([end[0], end[1], v.top])
      const buried = !v.to && (v.top ?? mid) - radius <= grade
      const checks = new Set<string>()
      if (v.blocked) checks.add('blocked')
      if (buried) checks.add('grade')
      if (!v.to) checks.add('waterproofing')
      if (v.mode === 'embedded' && (!wall || v.host !== floor + '/' + wall.id)) checks.add('host')
      const world = ([x, y, z]: Point): Point => [x, y, z + f.elevation * 1000]
      let lengthM = 0
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!,
          b = path[i]!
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
        open: !buried && !v.blocked,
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
