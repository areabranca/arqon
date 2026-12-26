import type { Floor, Model } from './model.js'
import { wallContinuity, type StoreyRow } from './storey.js'
import { findClashes } from './coordination.js'
import { buildingChecks } from './multidisciplinary.js'

const mm = (v: number) => Math.round(v * 1000)
function vertical(f: Floor) {
  const features = (f.members ?? [])
    .filter((m) => m.kind === 'column' || m.vertical)
    .map((m) => ({
      key: f.name + '.' + m.id,
      kind: String(m.kind),
      systems: [...(m.systems ?? [])].sort().join(','),
      signature: [m.x, m.y, m.width, m.depth].map(mm).join(','),
      base: mm(f.elevation + m.elevation),
      top: mm(f.elevation + m.elevation + m.height),
    }))
  if (f.stair) {
    const s = f.stair
    features.push({
      key: f.name + '.' + s.id,
      kind: 'stair',
      systems: '',
      signature: [s.x, s.y, s.width, s.depth].map(mm).join(','),
      base: mm(f.elevation),
      top: mm(f.elevation + s.rise),
    })
  }
  for (const [i, ring] of (f.construction?.voids ?? []).entries()) {
    const vertices = ring.map((p) => p.map(mm).join(','))
    if (vertices[0] === vertices.at(-1)) vertices.pop()
    const edges = vertices
      .map((p, j) => [p, vertices[(j + 1) % vertices.length]].sort().join('/'))
      .sort()
    features.push({
      key: f.name + '.void' + (i + 1),
      kind: 'shaft',
      systems: '',
      signature: edges.join('|'),
      base: mm(f.elevation),
      top: mm(f.elevation + f.height),
    })
  }
  return features
}
/** Compare millimetre footprints. A missing continuation may be intentional. */
export function verticalContinuity(model: Model) {
  const levels = model.floors.map(vertical)
  return levels.slice(1).flatMap((upper, i) => {
    const lower = levels[i]!,
      a = model.floors[i]!,
      b = model.floors[i + 1]!
    const linked = new Set<string>()
    function link(
      x?: ReturnType<typeof vertical>[number],
      y?: ReturnType<typeof vertical>[number],
    ) {
      const gapMm = x && y ? y.base - x.top : null
      return {
        lower: a.name,
        upper: b.name,
        kind: (x ?? y)!.kind,
        from: x?.key ?? null,
        to: y?.key ?? null,
        gapMm,
        status: !x ? 'start' : !y ? 'end' : gapMm === 0 ? 'continuous' : 'offset',
      }
    }
    const rows = lower.map((x) => {
      const y = upper.find(
        (v) =>
          !linked.has(v.key) &&
          v.kind === x.kind &&
          v.systems === x.systems &&
          v.signature === x.signature,
      )
      if (y) linked.add(y.key)
      return link(x, y)
    })
    return [...rows, ...upper.filter((y) => !linked.has(y.key)).map((y) => link(undefined, y))]
  })
}
export function buildingIssues(model: Model, rows: (StoreyRow & { floor: string })[] = []) {
  const wallIds = new Map(
    model.floors.flatMap((f) => f.walls.map((w) => [f.name + '.' + w.id, w.ifcId] as const)),
  )
  const items: {
    id: string
    title: string
    description: string
    targets: string[]
    guids: string[]
  }[] = []
  function add(
    kind: string,
    target: string,
    detail: string,
    targets = [target],
    guids = targets.flatMap((k) => (wallIds.get(k) ? [wallIds.get(k)!] : [])),
  ) {
    items.push({
      id: JSON.stringify([kind, target, detail]),
      targets,
      guids,
      title: kind + ' · ' + target,
      description: detail,
    })
  }
  for (const r of rows)
    if (r.status !== 'matched' && r.status !== 'proposed')
      add(r.status, r.floor + ' / ' + r.guid, r.reason ?? 'IFC', [], [r.guid])
  for (const c of findClashes(model))
    add('Clash', c.structure + ' × ' + c.service, c.assignedTo, [c.structure, c.service])
  for (const c of buildingChecks(model))
    add(c.kind, c.target, c.related.join(', '), [c.target, ...c.related])
  for (const p of wallContinuity(model))
    for (const w of p.walls) {
      const gaps = w.intervals.filter((i) => i.gapMm !== p.clearanceMm)
      if (w.unmatchedMm || gaps.length)
        add(
          'Wall alignment',
          w.key,
          p.lower +
            ' → ' +
            p.upper +
            ' · ' +
            w.unmatchedMm +
            ' mm unmatched · ' +
            gaps.length +
            ' offsets',
        )
    }
  for (const r of verticalContinuity(model))
    if (r.status !== 'continuous')
      add(
        r.kind + ' / ' + r.status,
        [r.from, r.to].filter(Boolean).join(' → '),
        r.lower + ' → ' + r.upper + (r.gapMm === null ? '' : ' · ' + r.gapMm + ' mm'),
        [r.from, r.to].filter((x): x is string => !!x),
      )
  return [...new Map(items.map((item) => [item.id, item])).values()]
}
