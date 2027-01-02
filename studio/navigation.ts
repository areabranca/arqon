import { materialLabel } from '../web/labels.js'
import {nativeEntries} from './native-entries.js'
import { wallIntersections } from '../sdk/envelope.js'
import { listedSlabs, openingDetail } from '../sdk/details.js'
import type { Model } from '../sdk/model.js'
import { runLength } from '../sdk/services.js'
import { tiledSurfaces } from '../sdk/surfaces.js'
import { boxLabel, mountLabel, pointLabel, shutterLabel, systemLabel } from './services.js'

import { declarations, type Span } from '../sdk/source.js'
export { declarations, type Span } from '../sdk/source.js'
export interface Entry {
  key: string
  /** Some nested elements share the mesh and source span of their host. */
  highlightKey?: string
  kind: string
  name: string
  floor: string
  source?: Span | undefined
  definition?: Span | undefined
  facts: Record<string, string>
}
const number = (n: number, u = 'm') => Number(n.toFixed(3)) + ' ' + u

export function indexProject(text: string, model: Model) {
  const spans = declarations(text)
  const conflicts = new Map<string, string[]>()
  if (model.floors.some((f) => f.forms?.length))
    for (const { a, b, overlapM3 } of wallIntersections(model)) {
      for (const [key, other] of [
        [a, b],
        [b, a],
      ] as const) {
        if (!conflicts.has(key)) conflicts.set(key, [])
        conflicts
          .get(key)!
          .push(other + (overlapM3 === null ? ' (?)' : ' · ' + overlapM3.toPrecision(4)+' m³'))
      }
    }
  const components = spans.filter((s) => s.kind === 'component')
  const entries: Entry[] = []
  const assemblies = new Map(model.assemblies.map((a) => [a.id, a]))
  for (const floor of model.floors) {
    const local = spans.filter((s) => s.parent?.kind === 'floor' && s.parent.name === floor.name)
    const add = (name: string, kind: string, facts: Entry['facts'], fallback?: string) => {
      const explicit = local.find((s) => s.name === name)
      const source = explicit ?? local.find((s) => s.name === fallback)
      const template = components.find((c) => c.name === source?.template)
      const definition =
        template &&
        (spans.find((s) => s.parent === template && source?.name + '_' + s.name === name) ??
          template)
      entries.push({
        name,
        kind,
        floor: floor.name,
        key: floor.name + '.' + name,
        source,
        definition,
        facts: conflicts.has(floor.name + '.' + name)
          ? { ...facts, 'Review intersections': conflicts.get(floor.name + '.' + name)!.join(', ') }
          : facts,
      })
    }
    for (const g of floor.forms ?? []) {
      add(g.id, g.role, {
        Plane: g.plane,
        Depth: number(g.depth),
        'Net volume': number(g.volume, 'm³'),
        Cuts: String(g.detailing?.openings.length ?? g.cuts.length),
        ...(g.detailing
          ? {
              Connections: g.detailing.joins?.map(j=>j.side+' → '+j.host+' ('+number(j.setback)+')').join(', ')??'—',
              Fills:g.detailing.openings.filter(o=>o.hosted).map(o=>o.id+' · '+o.hosted!.kind+' · '+number(o.hosted!.width)).join(', ')||'—',
              Assembly: g.detailing.assembly,
              Trim: g.detailing.trim ?? '—',
              Layers: g.detailing.layers
                .map((l) => materialLabel(l.material) + ' ' + number(l.volume, 'm³'))
                .join(' · '),
            }
          : {}),
        ...(g.ifcId ? { GlobalId: g.ifcId } : {}),
      })
      const host = entries.at(-1)!
      for (const o of g.detailing?.openings ?? []) {
        if (!o.hosted) continue
        entries.push({
          key: host.key + '.' + o.id,
          highlightKey: host.key,
          name: o.id,
          floor: floor.name,
          kind: o.hosted.kind,
          source: host.source,
          facts: {
            Host: g.id,
            Width: number(o.hosted.width),
            Height: number(o.head - o.sill),
          },
        })
      }
    }
    for (const r of floor.rooms)
      add(r.name, r.kind, {
        Width: number(r.width),
        Depth: number(r.depth),
        Area: number(r.area, 'm²'),
        Perimeter: number(r.perimeter),
        Finish: r.finish ?? '—',
        Ceiling: r.ceiling ?? '—',
      })
    for (const w of floor.walls) {
      const layers = assemblies.get(w.assembly ?? '')?.layers
      const owners = w.sides.map((s) => s.split('.')[0]!)
      const owner = owners.find((n) => w.id.startsWith(n + '_')) ?? owners[0]
      add(
        w.id,
        'wall',
        {
          ...(w.ifcId ? { GlobalId: w.ifcId } : {}),
          ...(w.baseOffset ? { Base: number(w.baseOffset) } : {}),
          Length: number(w.end - w.start),
          Height: number(w.height),
          Thickness: number(w.thickness * 1000, 'mm'),
          'Net area': number(w.netArea, 'm²'),
          Assembly: w.assembly ?? '—',
          ...(layers ? {
            Layers: layers
              .map((l) => materialLabel(l.material) + ' ' + number(l.thickness * 1000, 'mm'))
              .join(' · '),
          } : {}),
        },
        owner,
      )
      for (const o of w.openings)
        add(
          o.id,
          o.kind,
          {
            ...(o.ifcId ? { GlobalId: o.ifcId } : {}),
            Host: w.id,
            ...(o.family ? { Family: o.family } : {}),
            'Rough area': number(o.width * o.height, 'm²'),
            'Clear area': number(openingDetail(o).netArea, 'm²'),
            Width: number(o.width),
            Height: number(o.height),
            Offset: number(o.offset),
            ...(o.kind === 'door' ? { Swing: o.swing ?? '—' } : { Sill: number(o.sill) }),
          },
          owner,
        )
    }
    for (const m of floor.members ?? [])
      add(
        m.id,
        m.kind,
        {
          Elevation: number(m.elevation),
          Width: number(m.width),
          Depth: number(m.depth),
          Height: number(m.height),
          ...(m.systems ? { System: m.systems.map(systemLabel).join(', ') } : {}),
          ...(m.boxType ? { Type: boxLabel(m.boxType) } : {}),
          ...(m.pointType ? { Type: pointLabel(m.pointType) } : {}),
          ...(m.circuit ? { Circuit: m.circuit } : {}),
          ...(m.fedFrom ? { Panel: m.fedFrom } : {}),
          ...(m.controls ? { Controls: m.controls.join(', ') } : {}),
          ...(m.materialId ? { Material: m.materialId } : {}),
          ...(m.diameter ? { Diameter: number(m.diameter * 1000, 'mm') } : {}),
          ...(m.insulation ? { Insulation: number(m.insulation * 1000, 'mm') } : {}),
          ...(m.fall
            ? {
                Fall: number(m.fall * 1000, 'mm'),
                Slope: number((m.fall / runLength(m)) * 100, '%'),
              }
            : {}),
          ...(m.startsAt ? { Start: m.startsAt } : {}),
          ...(m.endsAt ? { End: m.endsAt } : {}),
          // A motor belongs to the declaration of its shutter.
        },
        m.pointType === 'shutter_motor' ? m.id.replace(/_motor$/, '') : undefined,
      )
    for (const s of floor.slats ?? [])
      add(s.id, 'slats', {
        Count: String(s.count),
        Slat: number(s.slat * 1000, 'mm'),
        Gap: number(s.gap * 1000, 'mm'),
        Run: number(s.run),
        Height: number(s.height),
        ...(s.base ? { Base: number(s.base) } : {}),
        ...(s.materialId ? { Material: s.materialId } : {}),
      })
    for (const s of floor.sills ?? [])
      add(s.id, 'sill', {
        Host: s.host,
        Width: number(s.width),
        Depth: number(s.depth),
        Thickness: number(s.thickness * 1000, 'mm'),
        Top: number(s.top),
        ...(s.materialId ? { Material: s.materialId } : {}),
      })
    for (const s of floor.shutters ?? [])
      add(s.id, 'shutter', {
        Host: s.host,
        Type: shutterLabel(s.shutterType),
        Mount: mountLabel(s.mount),
        Width: number(s.width),
        Height: number(s.height),
        Box: Math.round(s.boxHeight * 1000) + ' × ' + Math.round(s.boxDepth * 1000) + ' mm',
        Closed: s.closed + ' %',
        ...(s.motor ? { Motor: s.motor } : {}),
        ...(s.materialId ? { Material: s.materialId } : {}),
      })
    for (const c of floor.ceilings ?? [])
      add(c.id, 'ceiling', {
        Room: c.room,
        Height: number(c.height),
        Thickness: number(c.thickness * 1000, 'mm'),
        Void: number((floor.height - c.height - c.thickness) * 1000, 'mm'),
        Area: number(c.area, 'm²'),
        ...(c.materialId ? { Material: c.materialId } : {}),
      })
    for (const t of floor.tiling ?? [])
      add(t.id, 'tiling', {
        Room: t.room,
        ...(t.offset ? { Offset: number(t.offset) } : {}),
        ...(t.width ? { Width: number(t.width) } : {}),
        Height: number(t.height),
        ...(t.base ? { Base: number(t.base) } : {}),
        Area: number(
          tiledSurfaces(floor, t).reduce((n, f) => n + f.area, 0),
          'm²',
        ),
        Material: t.material,
      })
    for (const u of floor.underfloor ?? [])
      add(u.id, 'underfloor', {
        Room: u.room,
        Manifold: u.manifold,
        Length: number(u.length),
        Spacing: number(u.spacing * 1000, 'mm'),
        Diameter: number(u.pipeDiameter * 1000, 'mm'),
        Area: number(u.area, 'm²'),
        Elevation: number(u.elevation),
        ...(u.materialId ? { Material: u.materialId } : {}),
      })
    if (floor.stair)
      add(floor.stair.id, 'stair', {
        Steps: String(floor.stair.steps),
        Rise: number(floor.stair.rise),
        Width: number(floor.stair.width),
      })
    for (const { geometry, thickness, id } of listedSlabs(floor))
      add(id, 'slab', {
        Thickness: number(thickness * 1000, 'mm'),
        'Net area': number(geometry.netArea, 'm²'),
        Volume: number(geometry.netArea * thickness, 'm³'),
        Voids: String(geometry.voids.length),
      })
    if (floor.roofThickness)
      add('@roof', 'roof', {
        Thickness: number(floor.roofThickness * 1000, 'mm'),
        Area: number(
          floor.rooms.reduce((n, r) => n + (r.kind === 'room' ? r.area : 0), 0),
          'm²',
        ),
      })
  }
  entries.push(...nativeEntries(text,model,spans))
  return { entries, components }
}
export function atOffset(entries: Entry[], offset: number, preferred?: string) {
  const contains = (s?: Span) => s && s.start <= offset && offset < s.end
  const matches = entries.filter((e) => contains(e.source) || contains(e.definition))
  const local = matches.filter(
    (e) => e.definition && e.definition.kind !== 'component' && contains(e.definition),
  )
  const choices = local.length ? local : matches
  return (
    choices.find((e) => e.key === preferred) ??
    choices.find((e) => e.source?.kind === 'instance' && e.name === e.source.name) ??
    choices[0]
  )
}

export function placement(text: string, model: Model, component: string, floorName: string) {
  const spans = declarations(text)
  const floor = model.floors.find((f) => f.name === floorName)!
  const target = spans.find((s) => s.kind === 'floor' && s.name === floorName)!
  const rooms = spans.filter(
    (s) => s.parent === target && ['room', 'pool', 'terrace', 'instance'].includes(s.kind),
  )
  const last = rooms.at(-1)
  const first = spans.find((s) => s.parent === target)
  const start = last?.end ?? first?.start ?? target.end - 1
  let i = 1
  while (spans.some((s) => s.name === component + i)) i++
  const x = Math.ceil(Math.max(0, ...floor.rooms.map((r) => r.x + r.width)) + 1)
  const existing = spans.some((s) => s.kind === 'component' && s.name === component)
  const edits = [
    {
      start,
      text:
        '\n    instance ' + component + i + ' of ' + component + ' { at (' + x + ' m, 0 m) }\n    ',
    },
  ]
  if (!existing) {
    const pos = spans.find((s) => s.kind === 'floor')!.start
    edits.push({
      start: pos,
      text:
        'component ' +
        component +
        ' {\n    size (4 m, 3 m)\n    door Entry { side south offset 0.4 m width 900 mm height 2.1 m swing left }\n  }\n\n  ',
    })
  }
  return { key: floorName + '.' + component + i, edits }
}
