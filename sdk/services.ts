import type { BoxType, Floor, Member, Model, PointType, ServiceSystem } from './model.js'

export type Discipline = 'HVAC' | 'Plumbing' | 'Gas' | 'Electrical' | 'Communications' | 'Security'
const disciplines: Record<ServiceSystem, Discipline> = {
  cold_water: 'Plumbing',
  hot_water: 'Plumbing',
  hot_water_return: 'Plumbing',
  black_water: 'Plumbing',
  grey_water: 'Plumbing',
  rain_water: 'Plumbing',
  gas: 'Gas',
  electric: 'Electrical',
  knx: 'Electrical',
  refrigerant: 'HVAC',
  condensate: 'HVAC',
  supply_air: 'HVAC',
  return_air: 'HVAC',
  exhaust_air: 'HVAC',
  ethernet: 'Communications',
  fibre: 'Communications',
  audio: 'Communications',
  intrusion_alarm: 'Security',
  fire_alarm: 'Security',
  flood_alarm: 'Security',
  solar_electric: 'Electrical',
  solar_heating: 'HVAC',
  heating_flow: 'HVAC',
  heating_return: 'HVAC',
  flue: 'HVAC',
}
export const serviceSystems = Object.freeze(Object.keys(disciplines) as ServiceSystem[])
const cables: ServiceSystem[] = [
  'electric',
  'knx',
  'ethernet',
  'fibre',
  'audio',
  'intrusion_alarm',
  'fire_alarm',
  'flood_alarm',
  'solar_electric',
]
/** Systems carried by cables. Their pipes are conduits and their ducts are trunking. */
export const isCable = (s: ServiceSystem) => cables.includes(s)
/** The cable system shared by a source and all points of one circuit. Appliances have none. */
export function circuitSystem(source: Member | undefined, points: Member[]): ServiceSystem {
  const shared = (source?.systems ?? []).filter(
    (s) => isCable(s) && points.every((p) => p.systems?.includes(s)),
  )
  return shared.includes('electric') ? 'electric' : (shared[0] ?? 'electric')
}
export const systemDiscipline = (s: ServiceSystem) => disciplines[s]
/** The first declared system decides. Untyped ducts and pipes keep their original discipline. */
export function serviceDiscipline(m: Member): Discipline {
  const system = m.systems?.[0]
  return system ? disciplines[system] : m.kind === 'pipe' ? 'Plumbing' : 'HVAC'
}
/** Every discipline that shares an element, such as electricity and heating for a heat pump. */
export const serviceDisciplines = (m: Member): Discipline[] =>
  m.systems?.length ? [...new Set(m.systems.map(systemDiscipline))] : [serviceDiscipline(m)]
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

/** Something a point still needs. A report for the designer, never a compile error. */
export type PointIssue =
  | { kind: 'connection'; system: ServiceSystem }
  | { kind: 'circuit' }
  | { kind: 'controller' }
  | { kind: 'target' }
export interface PointRow {
  element: string
  floor: string
  room: string | null
  type: PointType
  systems: ServiceSystem[]
  /** Underside above the finished floor, in metres. */
  elevationM: number
  circuit: string | null
  panel: string | null
  controls: string[]
  controlledBy: string[]
  /** Pipes that start or end at this point. */
  connections: { element: string; systems: ServiceSystem[] }[]
  missing: PointIssue[]
}
export interface CircuitRow {
  panel: string
  circuit: string
  count: number
  types: Partial<Record<PointType, number>>
  points: string[]
}
export interface PointSchedule {
  points: PointRow[]
  circuits: CircuitRow[]
}
function roomAt(floor: Floor, x: number, y: number) {
  const inside = (p: [number, number][]) => {
    let hit = false
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[i]!,
        [bx, by] = p[j]!
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
    }
    return hit
  }
  return floor.rooms.find((r) => inside(r.boundary))?.name ?? null
}
const powered: PointType[] = ['socket', 'light', 'washing_machine', 'dishwasher']
/** Commands are complete without a circuit. A light or a socket is not. */
const commands: PointType[] = ['switch', 'sensor', 'actuator', 'thermostat']
const commanding: PointType[] = ['switch', 'sensor', 'thermostat']
/** List every point with its circuit, commands and pipes, and group circuits by panel. */
export function pointSchedule(model: Model): PointSchedule {
  const connections = new Map<string, PointRow['connections']>()
  const controllers = new Map<string, string[]>()
  const push = <T>(map: Map<string, T[]>, key: string, value: T) =>
    map.set(key, [...(map.get(key) ?? []), value])
  for (const floor of model.floors)
    for (const m of floor.members ?? []) {
      const element = floor.name + '.' + m.id
      for (const to of new Set([m.startsAt, m.endsAt]))
        if (to) push(connections, to, { element, systems: m.systems ?? [] })
      for (const to of m.controls ?? []) push(controllers, to, element)
    }
  const points: PointRow[] = []
  const circuits = new Map<string, CircuitRow>()
  for (const floor of model.floors)
    for (const m of floor.members ?? []) {
      if (m.kind !== 'point' || !m.pointType) continue
      const element = floor.name + '.' + m.id
      const type = m.pointType
      const systems = m.systems ?? []
      const joined = connections.get(element) ?? []
      const controlledBy = controllers.get(element) ?? []
      const missing: PointIssue[] = systems
        .filter(
          (s) =>
            !isCable(s) &&
            !joined.some(
              (c) =>
                c.systems.includes(s) || (s === 'grey_water' && c.systems.includes('black_water')),
            ),
        )
        .map((system) => ({ kind: 'connection', system }))
      const wired = powered.includes(type) || (systems.some(isCable) && !commands.includes(type))
      if (wired && !m.circuit) missing.push({ kind: 'circuit' })
      if (type === 'light' && !controlledBy.length) missing.push({ kind: 'controller' })
      if (commanding.includes(type) && !m.controls?.length) missing.push({ kind: 'target' })
      points.push({
        element,
        floor: floor.name,
        room: roomAt(floor, m.x + m.width / 2, m.y + m.depth / 2),
        type,
        systems,
        elevationM: m.elevation,
        circuit: m.circuit ?? null,
        panel: m.fedFrom ?? null,
        controls: m.controls ?? [],
        controlledBy,
        connections: joined,
        missing,
      })
      if (!m.circuit || !m.fedFrom) continue
      const key = m.fedFrom + '/' + m.circuit
      const row = circuits.get(key) ?? {
        panel: m.fedFrom,
        circuit: m.circuit,
        count: 0,
        types: {},
        points: [],
      }
      row.count++
      row.types[type] = (row.types[type] ?? 0) + 1
      row.points.push(element)
      circuits.set(key, row)
    }
  return { points, circuits: [...circuits.values()] }
}

export interface LoopRun {
  from: [number, number]
  to: [number, number]
  /** Outermost point of the semicircle that leads to the next run. */
  turn: [number, number] | null
}
/** Straight runs of an underfloor serpentine. Its path stores the square corners. */
export function loopRuns(path: [number, number][]): LoopRun[] {
  const runs: LoopRun[] = []
  for (let i = 0; i + 1 < path.length; i += 2) {
    const [ax, ay] = path[i]!,
      [bx, by] = path[i + 1]!
    const length = Math.hypot(bx - ax, by - ay)
    const before = path[i - 1],
      after = path[i + 2]
    const cut = (p?: [number, number], q?: [number, number]) =>
      p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) / 2 / length : 0
    const a = cut(before, path[i]),
      b = 1 - cut(after, path[i + 1])
    runs.push({
      from: [ax + (bx - ax) * a, ay + (by - ay) * a],
      to: [ax + (bx - ax) * b, ay + (by - ay) * b],
      turn: after ? [(bx + after[0]) / 2, (by + after[1]) / 2] : null,
    })
  }
  return runs
}
