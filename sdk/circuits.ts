import type { Floor, Member, Model, PointType } from './model.js'
import { installationRule } from './installation.js'
import type { TextEdit } from './room-edit.js'
import { circuitSystem } from './services.js'
import { declarations } from './source.js'

/**
 * Portuguese low-voltage rules for dwellings. A screen of declared data, not a design or a
 * certificate. Clauses marked as usual practice are not requirements of the text.
 */
export const circuitPack = Object.freeze({
  id: 'PT.RTIEBT.dwelling',
  version: '0.1.0',
  country: 'PT',
  scope: 'dwelling',
  instrument:
    'Regras Técnicas das Instalações Elétricas de Baixa Tensão · Portaria n.º 949-A/2006, alterada pela Portaria n.º 252/2015',
  checkedOn: '2026-12-26',
  source: 'https://diariodarepublica.pt/dr/legislacao-consolidada/portaria/2006-70055500',
  vehicles: 'https://diariodarepublica.pt/dr/detalhe/portaria/252-2015-70055493',
  /** The consolidated text omits this table. */
  sections: 'https://codigo.aguiarcosta.com/r/C.3.5.4',
})
export type CircuitUse =
  | 'lighting'
  | 'sockets'
  | 'washing'
  | 'cooking'
  | 'water_heating'
  | 'climate'
  | 'vehicle'
  | 'solar'
  | 'control'
  | 'shutters'
  | 'other'
export type CircuitCheck =
  | 'points'
  | 'climate_separate'
  | 'climate_count'
  | 'section'
  | 'separate_uses'
  | 'dedicated'
  | 'vehicle_dedicated'
  | 'vehicle_rcd'
  | 'rcd'
  | 'bath_zone'
  | 'bath_equipment'
  | 'bath_rcd'
  | 'no_circuit'
  | 'floor_panel'
export interface CircuitFinding {
  /** A circuit such as `Ground.Panel/Lights`, a point or a floor. */
  target: string
  clause: string
  check: CircuitCheck
  status: 'pass' | 'fail' | 'missing' | 'review'
  reason: string
  value: number | null
  limit: number | null
  elements: string[]
}
export interface CircuitSummary {
  circuit: string
  uses: CircuitUse[]
  /** Points of use. Switches, sensors and thermostats only command. */
  points: number
  sectionMm2: number | null
  breakerA: number | null
  rcdMa: number | null
}
const uses: Partial<Record<PointType, CircuitUse>> = {
  light: 'lighting',
  socket: 'sockets',
  refrigerator: 'sockets',
  hood: 'sockets',
  washing_machine: 'washing',
  dryer: 'washing',
  dishwasher: 'washing',
  oven: 'cooking',
  hob: 'cooking',
  water_heater: 'water_heating',
  hot_water_tank: 'water_heating',
  heat_pump: 'climate',
  boiler: 'climate',
  biomass_boiler: 'climate',
  stove: 'climate',
  radiator: 'climate',
  ac_indoor: 'climate',
  ac_outdoor: 'climate',
  fan_coil: 'climate',
  ev_charger: 'vehicle',
  inverter: 'solar',
  actuator: 'control',
  shutter_motor: 'shutters',
}
const commands: PointType[] = ['switch', 'sensor', 'thermostat']
/** Minimum copper sections of clause 801.5.8, in mm². */
const sections: Partial<Record<CircuitUse, number>> = {
  lighting: 1.5,
  sockets: 2.5,
  washing: 2.5,
  water_heating: 2.5,
  cooking: 4,
  climate: 2.5,
}
/** One appliance for each circuit. Required for vehicles, usual practice for the others. */
const single: CircuitUse[] = ['washing', 'cooking', 'water_heating', 'vehicle', 'solar']
const MAX_POINTS = 8
const MAX_CLIMATE = 5
const MAX_RCD = 30

/** What a point uses its circuit for. Null for commands and for points without electricity. */
export function circuitUse(m: Member): CircuitUse | null {
  const type = m.pointType
  if (!type || commands.includes(type)) return null
  const electric = m.systems?.includes('electric')
  if (!electric && type !== 'washing_machine' && type !== 'dishwasher') return null
  // A heat pump that only prepares hot water is a water heater.
  if (
    type === 'heat_pump' &&
    !m.systems?.includes('heating_flow') &&
    m.systems?.includes('hot_water')
  )
    return 'water_heating'
  return uses[type] ?? 'other'
}
interface Point {
  key: string
  floor: Floor
  member: Member
  use: CircuitUse | null
}
function electricPoints(model: Model) {
  const members = new Map<string, Point>()
  for (const floor of model.floors)
    for (const member of floor.members ?? [])
      members.set(floor.name + '.' + member.id, {
        key: floor.name + '.' + member.id,
        floor,
        member,
        use: circuitUse(member),
      })
  const circuits = new Map<string, Point[]>()
  for (const p of members.values()) {
    const { circuit, fedFrom } = p.member
    if (!circuit || !fedFrom) continue
    const key = fedFrom + '/' + circuit
    circuits.set(key, [...(circuits.get(key) ?? []), p])
  }
  for (const [key, points] of circuits)
    if (
      circuitSystem(
        members.get(key.slice(0, key.lastIndexOf('/')))?.member,
        points.map((p) => p.member),
      ) !== 'electric'
    )
      circuits.delete(key)
  return { members, circuits }
}
const nameOf = (circuit: string) => circuit.slice(circuit.lastIndexOf('/') + 1)
const centre = (m: Member) => [m.x + m.width / 2, m.y + m.depth / 2] as const
function roomAt(floor: Floor, m: Member) {
  const [x, y] = centre(m)
  return floor.rooms.find((r) => {
    let hit = false
    r.boundary.forEach(([ax, ay], i) => {
      const [bx, by] = r.boundary[(i + 1) % r.boundary.length]!
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
    })
    return hit
  })?.name
}
/** Plan distance between two boxes, in metres at millimetre precision. */
function gap(a: Member, b: Member) {
  const dx = Math.max(a.x - b.x - b.width, b.x - a.x - a.width, 0),
    dy = Math.max(a.y - b.y - b.depth, b.y - a.y - a.depth, 0)
  return Math.round(Math.hypot(dx, dy) * 1000) / 1000
}
/** Volume of clause 701.32 around one bath or shower tray. Null outside volumes 0 to 3. */
function bathVolume(device: Member, tray: Member): 1 | 2 | 3 | null {
  const distance = gap(device, tray)
  const high = device.elevation >= 2.25
  if (distance <= 0) return high ? 2 : 1
  if (distance <= 0.6) return high ? 3 : 2
  return distance <= 3 && !high ? 3 : null
}

/** Compare the declared electrical circuits with the Portuguese rules for dwellings. */
export function screenCircuits(model: Model) {
  const { members, circuits } = electricPoints(model)
  const findings: CircuitFinding[] = []
  const add = (
    target: string,
    clause: string,
    check: CircuitCheck,
    status: CircuitFinding['status'],
    reason: string,
    elements: string[] = [],
    value: number | null = null,
    limit: number | null = null,
  ) => findings.push({ target, clause, check, status, reason, value, limit, elements })
  const keys = (points: Point[]) => points.map((p) => p.key)
  const summary: CircuitSummary[] = []
  const rcdOf = (p: Point) =>
    p.member.circuit ? (installationRule(model, 'electric', p.member.circuit)?.rcd ?? null) : null

  for (const [circuit, all] of circuits) {
    const points = all.filter((p) => p.use)
    const kinds = [...new Set(points.map((p) => p.use!))]
    const rule = installationRule(model, 'electric', nameOf(circuit))
    const section = rule?.section ?? null,
      rcd = rule?.rcd ?? null
    summary.push({
      circuit,
      uses: kinds,
      points: points.length,
      sectionMm2: section,
      breakerA: rule?.breaker ?? null,
      rcdMa: rcd,
    })
    if (!points.length) continue
    add(
      circuit,
      '801.5.3',
      'points',
      points.length <= MAX_POINTS ? 'pass' : 'fail',
      `The circuit feeds ${points.length} points of use. As a rule a final circuit feeds no more than ${MAX_POINTS}.`,
      keys(points),
      points.length,
      MAX_POINTS,
    )
    const climate = points.filter((p) => p.use === 'climate')
    if (climate.length) {
      const alone = climate.length === points.length
      add(
        circuit,
        '801.5.3',
        'climate_separate',
        alone ? 'pass' : 'fail',
        alone
          ? 'Fixed heating and cooling has its own circuit.'
          : 'Fixed heating and cooling shares a circuit with other uses. It needs its own circuits.',
        keys(points),
      )
      add(
        circuit,
        '801.5.3',
        'climate_count',
        climate.length <= MAX_CLIMATE ? 'pass' : 'fail',
        `The circuit feeds ${climate.length} fixed heating or cooling units. The limit is ${MAX_CLIMATE}.`,
        keys(climate),
        climate.length,
        MAX_CLIMATE,
      )
    }
    const vehicles = points.filter((p) => p.use === 'vehicle')
    if (vehicles.length) {
      const alone = points.length === 1
      add(
        circuit,
        '722.311',
        'vehicle_dedicated',
        alone ? 'pass' : 'fail',
        alone
          ? 'The vehicle charger has a dedicated circuit.'
          : 'Each vehicle charger needs a dedicated circuit.',
        keys(points),
      )
      add(
        circuit,
        '722.531.2.101',
        'vehicle_rcd',
        rcd === null ? 'missing' : rcd <= MAX_RCD ? 'pass' : 'fail',
        rcd === null
          ? 'Declare the residual current device of the vehicle charger. It must not exceed 30 mA.'
          : `The vehicle charger has a ${rcd} mA residual current device. The limit is 30 mA.`,
        keys(vehicles),
        rcd,
        MAX_RCD,
      )
    }
    // Climate and vehicles already have a stricter check above.
    const shared = kinds.filter((k) => k !== 'climate' && k !== 'vehicle')
    if (shared.length > 1 && !climate.length && !vehicles.length) {
      add(
        circuit,
        '314.2',
        'separate_uses',
        'review',
        `The circuit mixes ${shared.join(', ').replaceAll('_', ' ')}. Parts that must be controlled separately need distinct circuits, and separate circuits for each use are usual practice.`,
        keys(points),
      )
    } else if (points.length > 1 && single.includes(kinds[0]!) && !vehicles.length)
      add(
        circuit,
        '314.1',
        'dedicated',
        'review',
        'Several large appliances share one circuit. One circuit for each is usual practice. The text requires sizing for their total power.',
        keys(points),
      )
    const needed = Math.max(...kinds.map((k) => sections[k] ?? 0))
    if (needed) {
      // Sockets may follow a 1.5 mm² lighting circuit under the two conditions of 801.5.8.
      const exception =
        section !== null &&
        section >= 1.5 &&
        needed === 2.5 &&
        kinds.includes('lighting') &&
        kinds.every((k) => k === 'lighting' || k === 'sockets')
      const status =
        section === null ? 'missing' : section >= needed ? 'pass' : exception ? 'review' : 'fail'
      add(
        circuit,
        '801.5.8',
        'section',
        status,
        section === null
          ? `Declare the wire section. The minimum for this use is ${needed} mm².`
          : status === 'review'
            ? `Sockets on a ${section} mm² lighting circuit need their own switching and separate fixed heating or cooling in the room.`
            : `The wires have ${section} mm². The minimum for this use is ${needed} mm².`,
        keys(points),
        section,
        needed,
      )
    }
    add(
      circuit,
      '801.5.9',
      'rcd',
      rcd === null ? 'missing' : 'pass',
      rcd === null
        ? 'No residual current device is declared. The main breaker or another device must protect this circuit.'
        : `A ${rcd} mA residual current device is declared.`,
      [],
      rcd,
    )
  }

  for (const p of members.values()) {
    if (p.use && !p.member.circuit)
      add(
        p.key,
        '314.1',
        'no_circuit',
        'missing',
        'The point uses electricity and has no circuit.',
        [p.key],
      )
    // Bathroom volumes.
    const type = p.member.pointType
    const electric = p.member.systems?.includes('electric')
    if (!type || !electric) continue
    const room = roomAt(p.floor, p.member)
    if (!room) continue
    const trays = [...members.values()].filter(
      (t) =>
        t.floor === p.floor &&
        (t.member.pointType === 'shower' || t.member.pointType === 'bath') &&
        roomAt(t.floor, t.member) === room,
    )
    if (!trays.length) continue
    const zones = trays.map((t) => ({ tray: t.key, zone: bathVolume(p.member, t.member) }))
    const nearest = zones.reduce((a, b) => ((b.zone ?? 9) < (a.zone ?? 9) ? b : a))
    const switchgear = type === 'socket' || type === 'switch' || type === 'thermostat'
    const rcd = rcdOf(p)
    const zone = nearest.zone
    if (switchgear) {
      const inside = zone === 1 || zone === 2
      add(
        p.key,
        zone === 1 ? '701.53.04' : zone === 2 ? '701.53.05' : '701.53.06',
        'bath_zone',
        inside ? 'fail' : 'pass',
        inside
          ? `The device is in volume ${zone} of the bath or shower. Mains sockets and switches are not allowed there.`
          : 'The device is outside volumes 0, 1 and 2 of the bath or shower.',
        [p.key, nearest.tray],
        zone,
      )
      // Volume 3 covers switchgear. Beyond it the rule names sockets.
      if (!inside && (zone === 3 || type === 'socket'))
        add(
          p.key,
          zone === 3 ? '701.53.06' : '701.53.07',
          'bath_rcd',
          rcd === null ? 'missing' : rcd <= MAX_RCD ? 'pass' : 'fail',
          rcd === null
            ? 'Declare a residual current device of 30 mA or less for this bathroom circuit.'
            : `The bathroom circuit has a ${rcd} mA residual current device. The limit is 30 mA.`,
          [p.key],
          rcd,
          MAX_RCD,
        )
    } else if (zone === 1 || zone === 2) {
      const heater = p.use === 'water_heating'
      const allowed = heater || (zone === 2 && (type === 'light' || p.use === 'climate'))
      add(
        p.key,
        zone === 1 ? '701.55.02' : '701.55.03',
        'bath_equipment',
        !allowed ? 'fail' : rcd !== null && rcd <= MAX_RCD ? 'pass' : 'review',
        !allowed
          ? `This equipment is not allowed in volume ${zone} of the bath or shower.`
          : `In volume ${zone}, use suitable equipment on a residual current device of 30 mA or less.`,
        [p.key, nearest.tray],
        zone,
      )
    }
  }
  // One panel for each floor, as a rule.
  const panels = model.floors.filter((f) =>
    f.members?.some((m) => m.boxType === 'panel' && m.systems?.includes('electric')),
  )
  if (panels.length)
    for (const floor of model.floors) {
      const powered = [...members.values()].filter((p) => p.floor === floor && p.use)
      if (!powered.length) continue
      const own = panels.includes(floor)
      add(
        floor.name,
        '801.1.1.4.4',
        'floor_panel',
        own ? 'pass' : 'review',
        own
          ? 'The floor has its own electric panel.'
          : 'As a rule each floor has its own panel. Confirm the reason for feeding it from another floor.',
        [],
      )
    }
  const count = (status: CircuitFinding['status']) =>
    findings.filter((f) => f.status === status).length
  return {
    pack: circuitPack,
    circuits: summary,
    findings,
    summary: {
      pass: count('pass'),
      fail: count('fail'),
      missing: count('missing'),
      review: count('review'),
    },
  }
}

export interface CircuitChange {
  element: string
  from: string | null
  to: string
  panel: string
}
const names: Record<CircuitUse, string> = {
  lighting: 'Lighting',
  sockets: 'Sockets',
  washing: 'Washing',
  cooking: 'Cooking',
  water_heating: 'WaterHeating',
  climate: 'Climate',
  vehicle: 'Vehicle',
  solar: 'Solar',
  control: 'Control',
  shutters: 'Shutters',
  other: 'Equipment',
}
/**
 * Split circuits by use and size. Circuits that already comply keep their name and points.
 * The result is a set of source edits for a person to review.
 */
export function proposeCircuits(source: string, model: Model) {
  const { members, circuits } = electricPoints(model)
  const spans = declarations(source)
  const taken = new Set(
    [...members.values()].flatMap((p) => (p.member.circuit ? [p.member.circuit] : [])),
  )
  const fresh = (base: string) => {
    let name = base
    for (let i = 2; taken.has(name); i++) name = base + i
    taken.add(name)
    return name
  }
  const limit = (use: CircuitUse) =>
    single.includes(use) ? 1 : use === 'climate' ? MAX_CLIMATE : MAX_POINTS
  interface Group {
    panel: string
    name: string
    use: CircuitUse
    points: Point[]
  }
  const groups: Group[] = []
  const target = new Map<string, { panel: string; name: string }>()
  /** New circuits that take over part of an old one for the same use. */
  const heirs = new Map<string, string[]>()
  const label = (use: CircuitUse, p: Point) => (single.includes(use) ? p.member.id : names[use])

  for (const [circuit, all] of circuits) {
    const panel = circuit.slice(0, circuit.lastIndexOf('/')),
      name = nameOf(circuit)
    const byUse = new Map<CircuitUse, Point[]>()
    for (const p of all) if (p.use) byUse.set(p.use, [...(byUse.get(p.use) ?? []), p])
    const parts = [...byUse].flatMap(([use, points]) => {
      const size = limit(use)
      return Array.from({ length: Math.ceil(points.length / size) }, (_, i) => ({
        use,
        points: points.slice(i * size, (i + 1) * size),
      }))
    })
    // The largest part keeps the name, so existing rules still apply to it.
    const keep = parts.reduce<(typeof parts)[number] | null>(
      (a, b) => (a && a.points.length >= b.points.length ? a : b),
      null,
    )
    for (const part of parts) {
      const own = part === keep ? name : fresh(label(part.use, part.points[0]!))
      if (part !== keep && part.use === keep!.use)
        heirs.set(name, [...(heirs.get(name) ?? []), own])
      groups.push({ panel, name: own, use: part.use, points: [...part.points] })
      for (const p of part.points) target.set(p.key, { panel, name: own })
    }
  }
  const electricPanels = [...members.values()].filter(
    (p) => p.member.boxType === 'panel' && p.member.systems?.includes('electric'),
  )
  for (const p of members.values()) {
    if (!p.use || p.member.circuit || !electricPanels.length) continue
    const [x, y] = centre(p.member)
    const distance = (q: Point) => {
      const [u, v] = centre(q.member)
      return (q.floor === p.floor ? 0 : 1e6) + Math.abs(u - x) + Math.abs(v - y)
    }
    const panel = electricPanels.reduce((a, b) => (distance(b) < distance(a) ? b : a)).key
    let group = groups.find(
      (g) => g.panel === panel && g.use === p.use && g.points.length < limit(g.use),
    )
    if (!group) {
      group = { panel, name: fresh(label(p.use, p)), use: p.use, points: [] }
      groups.push(group)
    }
    group.points.push(p)
    target.set(p.key, { panel, name: group.name })
  }
  // Commands follow the first thing that they control on the same panel.
  for (const p of members.values()) {
    const { circuit, fedFrom, controls, pointType } = p.member
    if (!circuit || !fedFrom || !pointType || !commands.includes(pointType)) continue
    const next = (controls ?? [])
      .map((key) => target.get(key))
      .find((t) => t && t.panel === fedFrom)
    if (next && circuits.get(fedFrom + '/' + circuit)?.includes(p)) target.set(p.key, next)
  }

  const edits: TextEdit[] = []
  const changes: CircuitChange[] = []
  const blank = (text: string) => text.replace(/\/\/[^\n]*/g, (c) => ' '.repeat(c.length))
  for (const [key, next] of target) {
    const { member } = members.get(key)!
    if (member.circuit === next.name) continue
    // The motor of a shutter is declared inside its shutter.
    const motor = member.pointType === 'shutter_motor'
    const declared = motor ? key.replace(/_motor$/, '') : key
    const span = spans.find(
      (s) =>
        s.kind === (motor ? 'shutter' : 'point') &&
        s.parent?.kind === 'floor' &&
        s.parent.name + '.' + s.name === declared,
    )
    if (!span) continue
    const body = blank(source.slice(span.start, span.end))
    const old = /\bcircuit\s+(\w+)(?=\s+from\b)/.exec(body)
    if (old) {
      const start = span.start + old.index + old[0].length - old[1]!.length
      edits.push({ start, end: start + old[1]!.length, text: next.name })
    } else {
      const at = /\s*(?:\bcontrols\b|\}\s*$)/.exec(body)
      if (!at) continue
      const floor = key.slice(0, key.indexOf('.'))
      const panel = next.panel.startsWith(floor + '.')
        ? next.panel.slice(floor.length + 1)
        : next.panel
      const start = span.start + at.index
      edits.push({ start, end: start, text: ` circuit ${next.name} from ${panel}` })
    }
    changes.push({ element: key, from: member.circuit ?? null, to: next.name, panel: next.panel })
  }
  // A rule for a split circuit also covers the new parts with the same use.
  const text = blank(source)
  for (const m of text.matchAll(/\binstallation\s+\w+\s*\{[^}]*\}/g)) {
    const list = /\bcircuit\s+(\[[^\]]*\]|\w+)/.exec(m[0])
    if (!list) continue
    const old = list[1]!.match(/\w+/g) ?? []
    const all = old.flatMap((name) => [name, ...(heirs.get(name) ?? [])])
    if (all.length === old.length) continue
    const start = m.index + list.index + list[0].length - list[1]!.length
    edits.push({ start, end: start + list[1]!.length, text: '[' + all.join(', ') + ']' })
  }
  edits.sort((a, b) => a.start - b.start)
  const result = [...edits]
    .reverse()
    .reduce((s, e) => s.slice(0, e.start) + e.text + s.slice(e.end), source)
  return { edits, changes, source: result }
}
