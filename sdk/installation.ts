import type { Floor, Installation, Member, Model, PointType, ServiceSystem } from './model.js'
import { loopLeads } from './interior.js'
import { circuitSystem, isCable, pipeDiameter, runLength } from './services.js'

export type XYZ = [number, number, number]
/** A run that the source does not declare. Its route and length are estimates. */
export interface InstallationRun {
  from: string
  to: string
  floor: string
  system: ServiceSystem
  /** Panel and circuit name, such as `Ground.Panel/Lights`. */
  circuit: string | null
  /** Corners in metres. Heights are relative to the finished floor of `floor`. */
  path: XYZ[]
  lengthM: number
  diameterMm: number
  tube: string | null
  cable: string | null
  /** Parallel wires or cables in the tube. Zero for pipes that carry a fluid. */
  wires: number
}
export interface InstallationRow {
  floor: string
  kind: 'tube' | 'cable'
  system: ServiceSystem
  material: string | null
  diameterMm: number | null
  /** Declared section of one cable or wire. */
  sectionMm2: number | null
  /** Total length. A cable row counts every parallel wire. */
  lengthM: number
  /** The part of the length that comes from estimated runs. */
  estimatedM: number
  rateEUR: number | null
  costEUR: number | null
  elements: string[]
}
export interface InstallationSchedule {
  rows: InstallationRow[]
  runs: InstallationRun[]
  /** Points with no declared source of this system on their floor. */
  unrouted: { element: string; system: ServiceSystem }[]
}
const diameters: Record<ServiceSystem, number> = {
  cold_water: 20,
  hot_water: 20,
  hot_water_return: 16,
  black_water: 110,
  grey_water: 50,
  rain_water: 90,
  gas: 22,
  electric: 20,
  knx: 20,
  refrigerant: 16,
  condensate: 20,
  supply_air: 100,
  return_air: 100,
  exhaust_air: 100,
  ethernet: 20,
  fibre: 20,
  audio: 20,
  intrusion_alarm: 16,
  fire_alarm: 16,
  flood_alarm: 16,
  solar_electric: 25,
  solar_heating: 22,
  heating_flow: 20,
  heating_return: 20,
  flue: 100,
}
const overhead: ServiceSystem[] = ['refrigerant', 'condensate']
/** Every point has its own line back to the rack. Other circuits pass from point to point. */
const star: ServiceSystem[] = ['ethernet', 'fibre', 'audio']
/** Air and flues need ducts and clear routes, so they are never estimated. */
const never: ServiceSystem[] = ['supply_air', 'return_air', 'exhaust_air', 'flue']
const heating: ServiceSystem[] = ['heating_flow', 'heating_return']
/** What each generator feeds. It does not need another source of the same system. */
const generators: Partial<Record<PointType, ServiceSystem[]>> = {
  heat_pump: [...heating, 'hot_water'],
  boiler: [...heating, 'hot_water'],
  biomass_boiler: [...heating, 'hot_water'],
  water_heater: ['hot_water'],
  ac_outdoor: ['refrigerant'],
  solar_collector: ['solar_heating'],
}
const distributors: Partial<Record<PointType, ServiceSystem[]>> = {
  manifold: heating,
  hot_water_tank: ['hot_water', 'hot_water_return'],
}
/** A tank with its own heat needs no hot water source. */
const heatSources: ServiceSystem[] = ['electric', 'gas', 'solar_heating', 'heating_flow']
/** Distance from the ceiling or the finished floor to a run. */
const DEPTH = 0.05
const round = (v: number) => Number(v.toFixed(3))

interface Node {
  key: string
  floor: Floor
  member: Member
  at: XYZ
}
function measure(path: XYZ[]) {
  let n = 0
  for (let i = 1; i < path.length; i++)
    n += path[i]!.reduce((sum, v, axis) => sum + Math.abs(v - path[i - 1]![axis]!), 0)
  return n
}
/** Up or down to the route level, along x, along y, then to the target. */
function lay(a: XYZ, b: XYZ, level: number): XYZ[] {
  const corners: XYZ[] = [a, [a[0], a[1], level], [b[0], a[1], level], [b[0], b[1], level], b]
  return corners.filter((p, i) => !i || measure([corners[i - 1]!, p]) > 1e-6)
}
/** The point of a member where a new run arrives. */
function meet(target: Node, from: XYZ, level: number): XYZ {
  const m = target.member
  if (m.kind !== 'pipe') return target.at
  const base = target.floor.elevation + m.elevation,
    r = pipeDiameter(m) / 2
  const clamp = (v: number, start: number, size: number) =>
    Math.min(Math.max(v, start), start + size)
  if (m.vertical) return [m.x + r, m.y + r, clamp(level, base, m.height)]
  return m.alongX
    ? [clamp(from[0], m.x, m.width), m.y + r, base + r]
    : [m.x + r, clamp(from[1], m.y, m.depth), base + r]
}

/** The rule for a circuit, or the rule for its whole system. */
export function installationRule(
  model: Model,
  system: ServiceSystem,
  circuit?: string | null,
): Installation | undefined {
  const rules = (model.installations ?? []).filter((r) => r.networks.includes(system))
  return (
    rules.find((r) => circuit && r.circuits?.includes(circuit)) ?? rules.find((r) => !r.circuits)
  )
}

/**
 * Give every point its tube and cable. Declared pipes are measured as they are. A point that
 * no declared pipe reaches gets an estimated run to its panel, manifold or nearest network.
 */
export function installationSchedule(model: Model): InstallationSchedule {
  const materials = new Map(model.materials.map((m) => [m.id, m]))
  const nodes = new Map<string, Node>()
  for (const floor of model.floors)
    for (const member of floor.members ?? [])
      nodes.set(floor.name + '.' + member.id, {
        key: floor.name + '.' + member.id,
        floor,
        member,
        at: [
          member.x + member.width / 2,
          member.y + member.depth / 2,
          floor.elevation + member.elevation + member.height / 2,
        ],
      })
  const ruleFor = (system: ServiceSystem, circuit?: string | null) =>
    installationRule(model, system, circuit)
  const rows = new Map<string, InstallationRow>()
  function count(
    floor: string,
    kind: InstallationRow['kind'],
    system: ServiceSystem,
    material: string | null,
    diameterMm: number | null,
    length: number,
    estimated: boolean,
    element: string,
    sectionMm2: number | null = null,
  ) {
    if (length <= 0) return
    const key = JSON.stringify([floor, kind, system, material, diameterMm, sectionMm2])
    const priced = material === null ? undefined : materials.get(material)
    const row = rows.get(key) ?? {
      floor,
      kind,
      system,
      material,
      diameterMm,
      sectionMm2,
      lengthM: 0,
      estimatedM: 0,
      rateEUR: priced?.unit === 'm' ? priced.price : null,
      costEUR: null,
      elements: [],
    }
    row.lengthM += length
    if (estimated) row.estimatedM += length
    if (!row.elements.includes(element)) row.elements.push(element)
    rows.set(key, row)
  }

  const runs: InstallationRun[] = []
  const served = new Set<string>()
  const serve = (key: string, system: ServiceSystem) => served.add(key + '|' + system)
  const isServed = (key: string, system: ServiceSystem) => served.has(key + '|' + system)
  function levelOf(node: Node, system: ServiceSystem, circuit?: string | null) {
    const route =
      ruleFor(system, circuit)?.route ??
      (isCable(system) || overhead.includes(system) ? 'ceiling' : 'floor')
    return node.floor.elevation + (route === 'ceiling' ? node.floor.height - DEPTH : -DEPTH)
  }
  function add(from: Node, to: Node, system: ServiceSystem, circuit: string | null = null) {
    const name = circuit?.slice(circuit.lastIndexOf('/') + 1)
    const rule = ruleFor(system, name)
    const level = levelOf(from, system, name)
    const path = lay(from.at, meet(to, from.at, level), level)
    const lengthM = round(measure(path))
    const diameterMm = Math.round((rule?.tubeDiameter ?? 0) * 1000) || diameters[system]
    const cabled = isCable(system)
    const run: InstallationRun = {
      from: from.key,
      to: to.key,
      floor: from.floor.name,
      system,
      circuit,
      path: path.map(([x, y, z]) => [round(x), round(y), round(z - from.floor.elevation)]),
      lengthM,
      diameterMm,
      tube: rule?.tube ?? null,
      cable: cabled ? (rule?.cable ?? null) : null,
      wires: cabled ? (rule?.wires ?? 1) : 0,
    }
    runs.push(run)
    count(run.floor, 'tube', system, run.tube, diameterMm, lengthM, true, run.from)
    count(
      run.floor,
      'cable',
      system,
      run.cable,
      null,
      lengthM * run.wires,
      true,
      run.from,
      rule?.section ?? null,
    )
    serve(from.key, system)
    serve(to.key, system)
  }

  // Declared pipes count as drawn. They also form the graph that declared cables follow.
  const links = new Map<string, string[]>()
  const lengths = new Map<string, number>()
  const link = (a: string, b: string) => links.set(a, [...(links.get(a) ?? []), b])
  for (const { key, floor, member: m } of nodes.values()) {
    const system = m.systems?.[0]
    if (m.kind !== 'pipe' || !system) continue
    const length = Math.hypot(runLength(m), m.fall ?? 0)
    const diameterMm = Math.round(pipeDiameter(m) * 1000)
    const rule = ruleFor(system)
    const fits = !rule?.tubeDiameter || Math.round(rule.tubeDiameter * 1000) === diameterMm
    const tube = m.materialId ?? (fits ? rule?.tube : null) ?? null
    count(floor.name, 'tube', system, tube, diameterMm, length, false, key)
    lengths.set(key, length)
    for (const to of new Set([m.startsAt, m.endsAt])) {
      if (!to) continue
      link(key, to)
      link(to, key)
      serve(to, system)
      if (system === 'black_water') serve(to, 'grey_water')
    }
  }
  /** Declared pipes between a panel and each point that they reach. */
  function reach(root: string, system: ServiceSystem) {
    const paths = new Map<string, string[]>([[root, []]])
    const queue = [root]
    for (const key of queue)
      for (const next of links.get(key) ?? []) {
        const m = nodes.get(next)?.member
        if (!m || paths.has(next) || !m.systems?.includes(system)) continue
        paths.set(next, [...paths.get(key)!, ...(m.kind === 'pipe' ? [next] : [])])
        queue.push(next)
      }
    return paths
  }

  const cabled = new Set<string>()
  const circuits = new Map<string, Node[]>()
  for (const node of nodes.values()) {
    const { circuit, fedFrom } = node.member
    if (!circuit || !fedFrom) continue
    const key = fedFrom + '/' + circuit
    circuits.set(key, [...(circuits.get(key) ?? []), node])
  }
  for (const [circuit, points] of circuits) {
    const root = nodes.get(points[0]!.member.fedFrom!)
    if (!root) continue
    const name = points[0]!.member.circuit!
    const system = circuitSystem(
      root.member,
      points.map((p) => p.member),
    )
    const paths = reach(root.key, system)
    const joined = points.filter((p) => paths.has(p.key))
    const radial = star.includes(system)
    // Radial cables repeat on a shared pipe. Other cables pass through each pipe once.
    const used = joined.flatMap((p) => paths.get(p.key)!)
    for (const pipe of radial ? used : new Set(used)) {
      cabled.add(pipe)
      const rule = ruleFor(system, name)
      count(
        nodes.get(pipe)!.floor.name,
        'cable',
        system,
        rule?.cable ?? null,
        null,
        lengths.get(pipe)! * (rule?.wires ?? 1),
        false,
        pipe,
        rule?.section ?? null,
      )
    }
    for (const p of [root, ...joined]) serve(p.key, system)
    // Grow the circuit from the panel, always adding the closest remaining point.
    const cost = (a: Node, b: Node) => measure(lay(a.at, b.at, levelOf(a, system, name)))
    const best = new Map<Node, { to: Node; cost: number }>()
    const relax = (to: Node) => {
      for (const [p, old] of best) {
        const n = cost(p, to)
        if (n < old.cost - 1e-9) best.set(p, { to, cost: n })
      }
    }
    for (const p of points) if (!paths.has(p.key)) best.set(p, { to: root, cost: cost(p, root) })
    if (!radial) joined.forEach(relax)
    while (best.size) {
      const [p, { to }] = [...best].reduce((a, b) => (b[1].cost < a[1].cost - 1e-9 ? b : a))
      best.delete(p)
      add(p, to, system, circuit)
      if (!radial) relax(p)
    }
  }
  // A declared conduit outside every circuit, such as a KNX bus, still holds its cable.
  for (const [key, length] of lengths) {
    const { floor, member } = nodes.get(key)!
    const system = member.systems![0]!
    if (cabled.has(key) || !isCable(system)) continue
    const rule = ruleFor(system)
    const wired = length * (rule?.wires ?? 1)
    const section = rule?.section ?? null
    count(floor.name, 'cable', system, rule?.cable ?? null, null, wired, false, key, section)
  }
  // A command without a circuit, such as a KNX button, runs to the nearest thing it controls.
  for (const node of nodes.values()) {
    const { controls, circuit, systems } = node.member
    const system = systems?.find(isCable)
    if (circuit || !system || !controls?.length || isServed(node.key, system)) continue
    const level = levelOf(node, system)
    const target = controls
      .map((key) => nodes.get(key))
      .filter((n): n is Node => !!n)
      .map((n) => ({ n, cost: measure(lay(node.at, n.at, level)) }))
      .reduce<{ n: Node; cost: number } | null>((a, b) => (a && a.cost <= b.cost ? a : b), null)
    if (target) add(node, target.n, system)
  }
  for (const floor of model.floors)
    for (const u of floor.underfloor ?? []) {
      const element = floor.name + '.' + u.id
      const diameterMm = Math.round(u.pipeDiameter * 1000)
      const tube = u.materialId ?? null
      count(floor.name, 'tube', 'heating_flow', tube, diameterMm, u.length, false, element)
      const manifold = nodes.get(u.manifold)
      if (!manifold) continue
      for (const { system, path } of loopLeads(u, manifold.member)) {
        const lengthM = round(measure(path))
        runs.push({
          from: element,
          to: manifold.key,
          floor: floor.name,
          system,
          circuit: null,
          path,
          lengthM,
          diameterMm,
          tube,
          cable: null,
          wires: 0,
        })
        count(floor.name, 'tube', system, tube, diameterMm, lengthM, true, element)
      }
    }

  const unrouted: InstallationSchedule['unrouted'] = []
  const systems = Object.keys(diameters) as ServiceSystem[]
  for (const floor of model.floors) {
    const local = [...nodes.values()].filter((n) => n.floor === floor)
    for (const system of systems) {
      if (never.includes(system)) continue
      const carries = (n: Node, s = system) => !!n.member.systems?.includes(s)
      const supplies = (n: Node) => {
        const type = n.member.pointType
        return !!type && [generators, distributors].some((g) => g[type]?.includes(system))
      }
      const generates = (n: Node) => {
        const type = n.member.pointType!
        return (
          generators[type]?.includes(system) ||
          (type === 'hot_water_tank' &&
            distributors[type]!.includes(system) &&
            heatSources.some((s) => carries(n, s)))
        )
      }
      const pending = local.filter(
        (n) => n.member.pointType && carries(n) && !isServed(n.key, system) && !generates(n),
      )
      const reached = local.filter(
        (n) =>
          (carries(n) || (system === 'grey_water' && carries(n, 'black_water'))) &&
          (n.member.kind === 'pipe' ||
            n.member.kind === 'box' ||
            supplies(n) ||
            isServed(n.key, system)),
      )
      const source = new Map<Node, Node>()
      /** Whether `node` already takes its supply through `through`. */
      const depends = (node: Node | undefined, through: Node) => {
        for (let n = node; n; n = source.get(n)) if (n === through) return true
        return false
      }
      while (pending.length) {
        let best: { from: Node; to: Node; cost: number } | null = null
        for (const from of pending) {
          const level = levelOf(from, system)
          for (const to of reached) {
            if (depends(to, from)) continue
            const cost = measure(lay(from.at, meet(to, from.at, level), level))
            if (!best || cost < best.cost - 1e-9) best = { from, to, cost }
          }
        }
        if (!best) break
        const { from, to } = best
        source.set(from, to)
        pending.splice(pending.indexOf(from), 1)
        add(from, to, system)
        if (!reached.includes(from)) reached.push(from)
      }
      for (const n of pending) unrouted.push({ element: n.key, system })
    }
  }
  const result = [...rows.values()].map((row) => {
    const lengthM = round(row.lengthM)
    return {
      ...row,
      lengthM,
      estimatedM: round(row.estimatedM),
      costEUR: row.rateEUR === null ? null : Number((lengthM * row.rateEUR).toFixed(2)),
    }
  })
  return { rows: result, runs, unrouted }
}
