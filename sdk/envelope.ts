import clip from 'polygon-clipping'
import { slabs, wallProfile, openingDetail, openingSchedule } from './details.js'
import { measure } from './survey.js'
import type { Floor, Model, Wall } from './model.js'
import type { XY } from './planning.js'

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
      wallM3: sum(walls.map((w) => w.volumeM3)),
      openingM2: sum(walls.map((w) => w.openingM2)),
    }
  })
  const above = model.floors.filter((f) => f.elevation >= 0)
  const rings = above.flatMap((f) => (f.envelope ? [[f.envelope]] : []))
  const available =
    rings.length === above.length &&
    !!rings.length &&
    floors.every((f) => f.maxOutsideM2 !== null && f.maxOutsideM2 <= tolerance)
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
    unlayeredWalls: sum(floors.map((f) => f.walls.filter((w) => w.layeredM3 === null).length)),
    unpricedLayers: rows.filter((r) => r.cost === null).length,
    pricedWallLayersEUR: sum(rows.map((r) => r.cost ?? 0)),
  }
}
