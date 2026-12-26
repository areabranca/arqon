import clip from 'polygon-clipping'
import { slabs, wallProfile, openingDetail, openingSchedule } from './details.js'
import { measure } from './survey.js'
import type { Floor, Model, Wall } from './model.js'
import type { XY } from './planning.js'

import { formMesh } from './forms.js'
import type { Form } from './model.js'

function projection(g: Form) {
  const vertices = formMesh(g).vertices
  const xs = vertices.map((p) => p[0]),
    ys = vertices.map((p) => p[1]),
    zs = vertices.map((p) => p[2])
  const x = Math.min(...xs),
    X = Math.max(...xs),
    y = Math.min(...ys),
    Y = Math.max(...ys)
  const vertical = g.plane === 'xy' && g.shift.every((n) => n === 0)
  const ring: XY[] = vertical
    ? g.boundary
    : [
        [x, y],
        [X, y],
        [X, Y],
        [x, Y],
      ]
  return {
    ring,
    low: Math.min(...zs),
    high: Math.max(...zs),
    exact: vertical && !g.cuts.length && !g.detailing?.openings.length && !g.detailing?.trim,
  }
}

// Positive intersections involving at least one profile. Only plain vertical
// prisms have an exact overlap volume. Other pairs require visual review.
export function wallIntersections(model: Model) {
  const solids = model.floors
    .flatMap((f) => {
      const rows = f.walls.map((w) => ({
        id: w.id,
        profile: false,
        ring: footprint(w),
        low: w.baseOffset ?? 0,
        high: (w.baseOffset ?? 0) + w.height,
        exact: !w.openings.length,
      }))
      for (const g of f.forms ?? [])
        if (g.role === 'wall') rows.push({ id: g.id, profile: true, ...projection(g) })
      return rows.map(({ ring, id, low, high, ...flags }) => {
        const x = ring.map((p) => p[0]),
          y = ring.map((p) => p[1])
        return {
          key: f.name + '.' + id,
          ring,
          ...flags,
          low: f.elevation + low,
          high: f.elevation + high,
          left: Math.min(...x),
          right: Math.max(...x),
          bottom: Math.min(...y),
          top: Math.max(...y),
        }
      })
    })
    .sort((a, b) => a.left - b.left)
  const pairs: { a: string; b: string; areaM2: number; overlapM3: number | null }[] = []
  solids.forEach((a, i) => {
    for (let j = i + 1; j < solids.length; j++) {
      const b = solids[j]!
      if (b.left >= a.right - tolerance) break
      const h = Math.min(a.high, b.high) - Math.max(a.low, b.low)
      if (
        !(a.profile || b.profile) ||
        h <= tolerance ||
        a.bottom >= b.top - tolerance ||
        a.top <= b.bottom + tolerance
      )
        continue
      const areaM2 = measure(clip.intersection([a.ring], [b.ring]))
      if (areaM2 > tolerance)
        pairs.push({
          a: a.key,
          b: b.key,
          areaM2,
          overlapM3: a.exact && b.exact ? h * areaM2 : null,
        })
    }
  })
  return pairs
}

const tolerance = 1e-6
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const area = (p: XY[]) => measure([[p]])
function footprint(w: Wall): XY[] {
  const [x, y] = w.from,
    a = Math.atan2(w.to[1] - y, w.to[0] - x),
    c = Math.cos(a),
    s = Math.sin(a)
  return wallProfile(w).map(([u, v]) => [x + c * u - s * v, y + s * u + c * v])
}
export function outsideEnvelope(f: Floor) {
  const outer = f.envelope
  if (!outer) return null
  const shapes = [
    ...slabs(f).map((p) => p.geometry.boundary),
    ...f.rooms.filter((r) => r.kind === 'room').map((r) => r.boundary),
    ...f.walls.map(footprint),
    ...(f.forms ?? []).filter((g) => g.role !== 'roof').map((g) => projection(g).ring),
  ]
  return shapes.reduce((max, p) => Math.max(max, measure(clip.difference([p], [outer]))), 0)
}
export function reconcileEnvelope(model: Model) {
  const issues: string[] = []
  const check = (key: string, delta: number) => {
    if (!Number.isFinite(delta) || Math.abs(delta) > tolerance) issues.push(key)
    return delta
  }
  const rows = model.quantities.filter((q) => q.kind === 'wall')
  const byHost = new Map<string, typeof rows>()
  for (const row of rows) {
    const key = row.floor + '.' + row.source
    if (!byHost.has(key)) byHost.set(key, [])
    byHost.get(key)!.push(row)
  }
  const materials = new Map(model.materials.map((m) => [m.id, m]))
  const floors = model.floors.map((f) => {
    const name = f.name
    if (!f.construction) throw Error('Expected explicit construction · ' + name)
    const outside = outsideEnvelope(f)
    if (outside === null) issues.push(name + '.missingEnvelope')
    else check(name + '.outsideEnvelope', outside)
    const plates = slabs(f).map(({ id, geometry: g, thickness }) => {
      const grossM2 = area(g.boundary),
        voidM2 = sum(g.voids.map(area)),
        netM2 = grossM2 - voidM2
      return {
        id,
        grossM2,
        voidM2,
        netM2,
        thickness,
        volumeM3: netM2 * thickness,
        deltaM2: check(name + '.' + id, netM2 - g.netArea),
      }
    })
    const walls = f.walls.map((w) => {
      const key = name + '.' + w.id
      const grossM2 = (w.solidEnd - w.solidStart) * w.height
      const openings = w.openings.map((o) => ({
        id: o.id,
        kind: o.kind,
        width: o.width,
        height: o.height,
        sill: o.sill,
        offset: o.offset,
        frame: o.frame ?? null,
        areaM2: o.width * o.height,
        clearM2: openingDetail(o).netArea,
      }))
      const openingM2 = sum(openings.map((o) => o.areaM2)),
        // Shutter boxes and window sills in the wall replace its masonry.
        recessM2 = sum([
          ...(f.shutters ?? [])
            .filter((s) => s.wall === w.id && s.mount === 'wall')
            .map((s) => s.width * s.boxHeight),
          ...(f.sills ?? [])
            .filter((s) => s.wall === w.id && s.embedded)
            .map((s) => s.width * s.thickness),
        ]),
        netM2 = grossM2 - openingM2 - recessM2
      const solidM2 = sum(w.solids.map((p) => (p.end - p.start) * (p.top - p.bottom)))
      const volumeM3 = area(wallProfile(w)) * w.height - (openingM2 + recessM2) * w.thickness
      const layers = byHost.get(key) ?? []
      byHost.delete(key)
      const expected = model.assemblies.find((a) => a.id === w.assembly)?.layers ?? []
      if (layers.length !== expected.length || (w.assembly && !expected.length))
        issues.push(key + '.layers')
      let offset = -w.thickness / 2
      const [a, b] = w.mitre ?? [0, 0]
      expected.forEach(({ material, thickness }, i) => {
        const row = layers[i],
          id = key + '.layer' + (i + 1)
        const surface = netM2 + (b - a) * (offset + thickness / 2) * w.height
        if (!row || row.material !== material || row.volume === null) issues.push(id)
        else {
          check(id + '.area', row.area - surface)
          const volume = surface * thickness
          check(id + '.volume', row.volume - volume)
          const spec = materials.get(material)
          if (!spec) issues.push(id + '.material')
          else {
            const mass = spec.density === null ? null : volume * spec.density
            const cost =
              spec.price === null ? null : (spec.unit === 'm3' ? volume : surface) * spec.price
            for (const [field, value] of [
              ['mass', mass],
              ['cost', cost],
            ] as const) {
              const actual = row[field]
              if (actual === null || value === null) {
                if (actual !== value) issues.push(id + '.' + field)
              } else check(id + '.' + field, actual - value)
            }
          }
        }
        offset += thickness
      })
      const layeredM3 = w.assembly ? sum(layers.map((q) => q.volume ?? 0)) : null
      return {
        id: w.id,
        layers,
        grossM2,
        openings,
        openingM2,
        netM2,
        solidM2,
        volumeM3,
        layeredM3,
        declaredDeltaM2: check(key + '.area', netM2 - w.netArea),
        solidDeltaM2: check(key + '.solids', solidM2 - netM2),
        layerDeltaM3: layeredM3 === null ? null : check(key + '.volume', layeredM3 - volumeM3),
      }
    })
    const profiles = (f.forms ?? []).filter((g) => g.role === 'wall')
    for (const g of profiles) {
      const key = name + '.' + g.id
      const layers = byHost.get(key) ?? []
      byHost.delete(key)
      if (!g.detailing) continue
      if (layers.length !== g.detailing.layers.length) issues.push(key + '.layers')
      for (const [i, l] of g.detailing.layers.entries()) {
        const row = layers[i]
        if (!row || row.material !== l.material || row.volume === null)
          issues.push(key + '.layer' + i)
        else check(key + '.layer' + i, row.volume - l.volume)
      }
      check(key + '.volume', sum(layers.map((l) => l.volume ?? 0)) - g.volume)
    }
    const rooms = f.rooms
      .filter((r) => r.kind === 'room')
      .map((r) => ({
        id: r.name,
        areaM2: area(r.boundary),
        deltaM2: check(name + '.' + r.name, area(r.boundary) - r.area),
      }))
    return {
      name,
      elevation: f.elevation,
      height: f.height,
      grossM2: f.envelope ? area(f.envelope) : null,
      maxOutsideM2: outside,
      rooms,
      plates,
      walls,
      roomM2: sum(rooms.map((r) => r.areaM2)),
      slabM2: sum(plates.map((p) => p.netM2)),
      slabM3: sum(plates.map((p) => p.volumeM3)),
      wallM3: sum(walls.map((w) => w.volumeM3)) + sum(profiles.map((g) => g.volume)),
      openingM2: sum(walls.map((w) => w.openingM2)),
    }
  })
  const above = model.floors.filter((f) => f.elevation >= 0)
  const rings = above.flatMap((f) => (f.envelope ? [[f.envelope]] : []))
  const available =
    rings.length === above.length &&
    !!rings.length &&
    floors.every((f) => f.maxOutsideM2 !== null && f.maxOutsideM2 <= tolerance)
  if (model.floors.some((f) => f.forms?.length))
    for (const p of wallIntersections(model))
      issues.push(p.a + ' / ' + p.b + (p.overlapM3 === null ? '.review' : '.overlap'))
  for (const key of byHost.keys()) issues.push(key + '.unknownHost')
  return {
    building: model.building,
    openingSchedule: openingSchedule(model),
    tolerance,
    issues,
    balanced: !issues.length,
    floors,
    footprintM2: available ? measure(clip.union(rings[0]!, ...rings.slice(1))) : null,
    grossM2: available ? sum(rings.map((p) => area(p[0]!))) : null,
    roomM2: sum(floors.map((f) => f.roomM2)),
    slabM2: sum(floors.map((f) => f.slabM2)),
    slabM3: sum(floors.map((f) => f.slabM3)),
    wallM3: sum(floors.map((f) => f.wallM3)),
    openingM2: sum(floors.map((f) => f.openingM2)),
    unlayeredWalls: sum(
      floors.map(
        (f) =>
          f.walls.filter((w) => w.layeredM3 === null).length +
          (model.floors.find((x) => x.name === f.name)?.forms ?? []).filter(
            (g) => g.role === 'wall' && !g.detailing,
          ).length,
      ),
    ),
    unpricedLayers: rows.filter((r) => r.cost === null).length,
    pricedWallLayersEUR: sum(rows.map((r) => r.cost ?? 0)),
  }
}
