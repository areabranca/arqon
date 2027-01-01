import type { Model, FoundationMember, BaseLiner } from './model.js'
import { axes, crossings } from './foundation-geometry.js'
import { stormwater } from './stormwater.js'

export function linerFace(h: FoundationMember, l: BaseLiner) {
  const axis =
    l.face === 'west' || l.face === 'east'
      ? 'x'
      : l.face === 'north' || l.face === 'south'
        ? 'y'
        : 'z'
  const [k, i, j] = axes[axis]
  const positive = ['east', 'north', 'top'].includes(l.face)
  const skin: FoundationMember = { ...h, id: l.id, axis, at: [...h.at], size: [...h.size] }
  const plane = h.at[k] + (positive ? h.size[k] : 0)
  skin.at[k] = plane - (positive ? 0 : l.thickness)
  skin.size[k] = l.thickness
  // Substrate rectangle, before extrusion. A point contact is not a seam.
  const bounds = ([0, 1, 2] as const).map((n) =>
    n === k ? ([plane, plane] as const) : ([h.at[n], h.at[n] + h.size[n]] as const),
  )
  return { skin, bounds, grossM2: (h.size[i] * h.size[j]) / 1e6 }
}
type Face = ReturnType<typeof linerFace>
function edge(a: Face, b: Face) {
  const overlap = a.bounds.map(
    ([lo, hi], i) => Math.min(hi, b.bounds[i]![1]) - Math.max(lo, b.bounds[i]![0]),
  )
  return overlap.filter((x) => x === 0).length === 2 ? Math.max(0, ...overlap) : 0
}
export function perimeterReview(model: Model) {
  return (model.routingMm?.foundations ?? []).map((s) => {
    const parts = (s.liners ?? []).map((l) => {
      const h = s.members.find((q) => q.id === l.host)!
      const f = linerFace(h, l)
      const holes = h.axis === f.skin.axis ? s.openings.filter((o) => o.host === h.id) : []
      const areaM2 = f.grossM2 - holes.reduce((n, o) => n + Math.PI * (o.diameter / 2000) ** 2, 0)
      return { ...l, ...f, holes, areaM2 }
    })
    const liners = parts.map((l) => {
      const issues: string[] = []
      const target = parts.find((b) => b.id === l.join)
      const seamMm = target ? edge(l, target) : 0
      if (target) {
        if (!seamMm) issues.push('gap')
        if (!l.lap) issues.push('noLap')
        if (l.lap > 0 && seamMm > 0 && l.lap * seamMm > Math.min(l.grossM2, target.grossM2) * 1e6)
          issues.push('lapRange')
      }
      for (const b of parts)
        if (b !== l && b.join !== l.id && l.join !== b.id && edge(l, b))
          issues.push('unjoined/' + b.id)
      for (const o of l.holes) {
        if (!o.sealed) issues.push('seal/' + o.id)
        if (!o.sleeve) issues.push('sleeve/' + o.id)
      }
      return { ...l, seamMm, issues, lapM2: (seamMm * l.lap) / 1e6 }
    })
    const uncovered = s.members
      .filter((h) => h.waterproof && !liners.some((l) => l.host === h.id))
      .map((h) => h.id)
    const drains = (s.perimeter ?? []).map((d) => {
      const issues: string[] = []
      const net = stormwater(model).find((n) => n.spec.roof === d.network && n.floor === s.floor)
      const box = net?.boxes.find((q) => q.id === d.chamber)
      const port = box?.ports.find((p) => p.other === s.id + '/' + d.id)
      if (!port) issues.push('port')
      if (!d.fabric) issues.push('fabric')
      if (!d.gravel) issues.push('gravel')
      const path: string[] = []
      let node = d.chamber
      while (net && !path.includes(node)) {
        path.push(node)
        for (const issue of net.issues) if (issue.at === node) issues.push(issue.code + '/' + node)
        if (net.nodes.some((q) => q.id === node && q.kind === 'outfall')) break
        const p = net.pipes.find((q) => q.from === node)
        if (!p) break
        node = p.to
      }
      const outfall =
        net?.nodes.find((q) => q.id === path.at(-1) && q.kind === 'outfall')?.id ?? null
      if (!outfall) issues.push('outfall')
      const segments = d.path.slice(1).map((b, i) => {
        const a = d.path[i]!,
          run = Math.hypot(b[0] - a[0], b[1] - a[1]),
          drop = a[2] - b[2]
        const hits = crossings(model, s.floor, s.id + '/' + d.id, a, b, d.diameter / 2)
        if (drop <= 0) issues.push('fall/' + (i + 1))
        for (const h of hits)
          issues.push((h.status === 'fits' ? 'review' : h.status) + '/' + h.host)
        return {
          a,
          b,
          fallPercent: (100 * drop) / run,
          lengthM: Math.hypot(run, drop) / 1000,
          hits,
        }
      })
      const lengthM = segments.reduce((n, p) => n + p.lengthM, 0)
      const width = (d.diameter + 2 * d.gravel) / 1000
      return {
        ...d,
        segments,
        issues,
        lengthM,
        pathToOutfall: path,
        outfall,
        side: port?.side ?? null,
        invert: port?.invert ?? null,
        gravelM3: (width ** 2 - Math.PI * (d.diameter / 2000) ** 2) * lengthM * (d.gravel ? 1 : 0),
        fabricM2: d.fabric ? 4 * width * lengthM : 0,
      }
    })
    return {
      id: s.id,
      floor: s.floor,
      liners,
      drains,
      uncovered,
      areaM2: liners.reduce((n, l) => n + l.areaM2 + l.lapM2, 0),
    }
  })
}
