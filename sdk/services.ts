import type { BoxType, Member, Model, ServiceSystem } from './model.js'

export type Discipline = 'HVAC' | 'Plumbing' | 'Gas' | 'Electrical'
const disciplines: Record<ServiceSystem, Discipline> = {
  cold_water: 'Plumbing',
  hot_water: 'Plumbing',
  hot_water_return: 'Plumbing',
  black_water: 'Plumbing',
  grey_water: 'Plumbing',
  rain_water: 'Plumbing',
  gas: 'Gas',
  electric: 'Electrical',
  refrigerant: 'HVAC',
  condensate: 'HVAC',
  supply_air: 'HVAC',
  return_air: 'HVAC',
  exhaust_air: 'HVAC',
}
export const serviceSystems = Object.freeze(Object.keys(disciplines) as ServiceSystem[])
/** The first declared system decides. Untyped ducts and pipes keep their original discipline. */
export function serviceDiscipline(m: Member): Discipline {
  const system = m.systems?.[0]
  return system ? disciplines[system] : m.kind === 'pipe' ? 'Plumbing' : 'HVAC'
}
/** Bare diameter in metres. A plain pipe stores it as its height. */
export const pipeDiameter = (m: Member) => m.diameter ?? m.height
/** Horizontal length of a run, or the height of a riser, in metres. */
export function runLength(m: Member) {
  if (m.kind === 'duct') return Math.max(m.width, m.depth)
  return m.vertical ? m.height : m.alongX ? m.width : m.depth
}
/** Signed rise of the axis from the start to the end of a sloped pipe, in metres. */
export function axisRise(m: Member) {
  if (!m.fall) return 0
  return m.downhill === 'east' || m.downhill === 'north' ? -m.fall : m.fall
}
/** Outer box including insulation. Insulation does not extend the ends of a run. */
export function serviceEnvelope(m: Member): Member {
  const t = m.insulation ?? 0
  if (!t) return m
  const mm = (v: number) => Math.round(v * 1000) / 1000
  const x = m.alongX ? 0 : t,
    y = m.vertical || m.alongX ? t : 0,
    z = m.vertical ? 0 : t
  return {
    ...m,
    x: mm(m.x - x),
    y: mm(m.y - y),
    elevation: mm(m.elevation - z),
    width: mm(m.width + 2 * x),
    depth: mm(m.depth + 2 * y),
    height: mm(m.height + 2 * z),
  }
}

export interface ServiceRow {
  floor: string
  kind: 'pipe' | 'duct' | 'box'
  systems: ServiceSystem[]
  type: BoxType | null
  material: string | null
  /** Pipe diameter, or the cross section of a duct or box, in millimetres. */
  sizeMm: number[]
  insulationMm: number | null
  count: number
  /** Axis length in metres. Null for boxes. Fittings and waste are excluded. */
  lengthM: number | null
  elements: string[]
}
/** Group typed services by floor, system and specification. Untyped members are not scheduled. */
export function serviceSchedule(model: Model): ServiceRow[] {
  const rows = new Map<string, ServiceRow>()
  const mm = (v: number) => Math.round(v * 1000)
  for (const floor of model.floors)
    for (const m of floor.members ?? []) {
      if (!m.systems?.length || (m.kind !== 'pipe' && m.kind !== 'duct' && m.kind !== 'box'))
        continue
      const alongX = m.width >= m.depth
      const row = {
        floor: floor.name,
        kind: m.kind,
        systems: m.systems,
        type: m.boxType ?? null,
        material: m.materialId ?? null,
        sizeMm:
          m.kind === 'pipe'
            ? [mm(pipeDiameter(m))]
            : m.kind === 'duct'
              ? [mm(alongX ? m.depth : m.width), mm(m.height)]
              : [mm(m.width), mm(m.depth), mm(m.height)],
        insulationMm: m.insulation ? mm(m.insulation) : null,
      }
      const key = JSON.stringify(row)
      const item = rows.get(key) ?? {
        ...row,
        count: 0,
        lengthM: m.kind === 'box' ? null : 0,
        elements: [],
      }
      item.count++
      if (item.lengthM !== null)
        item.lengthM = Number((item.lengthM + Math.hypot(runLength(m), m.fall ?? 0)).toFixed(6))
      item.elements.push(floor.name + '.' + m.id)
      rows.set(key, item)
    }
  return [...rows.values()]
}
