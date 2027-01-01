import type { Model, AirNode } from './model.js'
import { reviewRoute } from './route-review.js'
import { pipe, box } from './stormwater.js'

function inside(boundary: [number, number][], x: number, y: number) {
  let hit = false
  for (const [i, [a, b]] of boundary.entries()) {
    const [u, v] = boundary[(i + 1) % boundary.length]!
    if (
      Math.abs((x - a) * (v - b) - (y - b) * (u - a)) < 1e-9 &&
      (x - a) * (x - u) <= 0 &&
      (y - b) * (y - v) <= 0
    )
      return true
    if (b > y !== v > y && x < a + ((y - b) * (u - a)) / (v - b)) hit = !hit
  }
  return hit
}
export function ventilation(model: Model) {
  return (model.routingMm?.ventilation ?? []).map((system) => {
    const { id, floor, kind, nodes, ducts, transfers } = system
    const f = model.floors.find((v) => v.name === floor)!
    const unit = nodes.find((n) => n.role === 'unit')!
    const issues: { code: string; target: string }[] = []
    function flag(code: string, target: string) {
      issues.push({ code, target })
    }
    if (!unit.access) flag('access', unit.id)
    const rooms = new Map<
      string,
      { room: string; supply: number; extract: number; incoming: number; outgoing: number }
    >()
    function balance(room: string) {
      if (!rooms.has(room))
        rooms.set(room, { room, supply: 0, extract: 0, incoming: 0, outgoing: 0 })
      return rooms.get(room)!
    }
    for (const t of transfers) {
      if (t.from) balance(t.from).outgoing += t.flow
      balance(t.to).incoming += t.flow
    }
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const sum = (ds: typeof ducts) => ds.reduce((a, d) => a + d.flow, 0)
    const totals = { supply: 0, extract: 0 }
    for (const n of nodes) {
      const connected = ducts.filter((d) => d.to === n.id || d.from === n.id)
      if (!connected.length) flag('disconnected', n.id)
      if (n.role === 'junction' && new Set(connected.map((d) => d.stream)).size > 1)
        flag('mixing', n.id)
      const [x, y, z] = n.point
      const contains = (r: (typeof f.rooms)[number]) =>
        inside(r.boundary, x / 1000, y / 1000) && z >= 0 && z <= f.height * 1000
      if (n.room && (n.role === 'supply' || n.role === 'extract')) {
        if (!f.rooms.some((r) => r.name === n.room && contains(r))) flag('room', n.id)
        balance(n.room)[n.role] += sum(connected)
        totals[n.role] += sum(connected)
      }
      if (
        (n.role === 'intake' || n.role === 'discharge') &&
        f.rooms.some((r) => r.kind === 'room' && contains(r))
      )
        flag('inside', n.id)
    }
    for (const stream of kind === 'double' ? ['supply', 'extract'] : ['extract']) {
      const ds = ducts.filter((d) => d.stream === stream)
      const seen = new Set<string>(),
        active = new Set<string>()
      function walk(key: string) {
        if (active.has(key)) {
          flag('cycle', key)
          return
        }
        if (seen.has(key)) return
        seen.add(key)
        active.add(key)
        for (const d of ds) if (d.from === key) walk(d.to)
        active.delete(key)
      }
      // Propagate paths on each side of the unit independently. A direct bypass
      // must not be hidden by another valid branch at the same terminal.
      function reach(reverse: boolean) {
        const keys = new Set([unit.id])
        for (let changed = true; changed; ) {
          changed = false
          for (const d of ds) {
            const [a, b] = reverse ? [d.to, d.from] : [d.from, d.to]
            if (keys.has(a) && !keys.has(b)) {
              keys.add(b)
              changed = true
            }
          }
        }
        return keys
      }
      const upstream = reach(true),
        downstream = reach(false)
      for (const d of ds) {
        walk(d.from)
        if (!upstream.has(d.to) && !downstream.has(d.from)) flag('bypass', d.id)
      }
      for (const n of nodes) {
        if (n.role !== 'unit' && n.role !== 'junction') continue
        const input = ds.filter((d) => d.to === n.id),
          output = ds.filter((d) => d.from === n.id)
        if (n.role === 'junction' && !input.length && !output.length) continue
        if (!input.length || !output.length) flag('path', n.id + '/' + stream)
        if (Math.abs(sum(input) - sum(output)) > 1e-6) flag('flow', n.id + '/' + stream)
      }
    }
    if (kind === 'double' && Math.abs(totals.supply - totals.extract) > 1e-6) flag('balance', id)
    // A closed loop of transfers can have zero net flow and no fresh air.
    const fed = new Set([...rooms.values()].filter((r) => r.supply > 0).map((r) => r.room))
    const drained = new Set([...rooms.values()].filter((r) => r.extract > 0).map((r) => r.room))
    for (let i = 0; i < transfers.length; i++)
      for (const t of transfers) {
        if (!t.from || fed.has(t.from)) fed.add(t.to)
        if (t.from && drained.has(t.to)) drained.add(t.from)
      }
    for (const t of transfers)
      if (!fed.has(t.to) || !drained.has(t.to)) flag('path', (t.from ?? 'outside') + '/' + t.to)
    const balances = [...rooms.values()].map((r) => {
      const net = r.supply + r.incoming - r.extract - r.outgoing
      if (Math.abs(net) > 1e-6) flag('transfer', r.room)
      return { ...r, net }
    })
    const global = (p: AirNode['point']): AirNode['point'] => [
      p[0],
      p[1],
      p[2] + f.elevation * 1000,
    ]
    const runs = ducts.map((d) => {
      const a = byId.get(d.from)!.point,
        b = byId.get(d.to)!.point
      const diameter = Math.max(d.width, d.height ?? 0)
      const mode = d.mode === 'ceiling' || d.mode === 'exposed' ? 'unspecified' : d.mode
      const { findings } = reviewRoute(model, { ...d, mode, diameter }, global(a), global(b))
      if (d.mode === 'ceiling') {
        const c = f.ceilings!.find((v) => v.id === d.host)!
        const r = d.width / 2 + d.clearance,
          h = (d.height ?? d.width) / 2 + d.clearance
        const xs = c.boundary.map((p) => p[0] * 1000),
          ys = c.boundary.map((p) => p[1] * 1000)
        if (
          [a, b].some(
            ([x, y, z]) =>
              z - h < (c.height + c.thickness) * 1000 ||
              z + h > f.height * 1000 ||
              x - r < Math.min(...xs) ||
              x + r > Math.max(...xs) ||
              y - r < Math.min(...ys) ||
              y + r > Math.max(...ys),
          )
        )
          flag('plenum', d.id)
      }
      const area = (d.height ? d.width * d.height : (Math.PI * d.width ** 2) / 4) / 1e6
      const lengthM = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1000
      return { ...d, lengthM, velocity: d.flow / 3600 / area, findings }
    })
    return { id, floor, kind, totals, balances, issues, runs, nodes, transfers }
  })
}
export function airGeometry(s: ReturnType<typeof ventilation>[number]) {
  const point = (key: string) => s.nodes.find((n) => n.id === key)!.point
  return [
    ...s.runs.map((d) => ({
      id: d.id,
      role: d.stream,
      duct: d,
      mesh: pipe(point(d.from), point(d.to), d.width, d.height),
    })),
    ...s.nodes.map((n) => ({
      id: n.id,
      role: n.role,
      duct: null,
      mesh: box(n.point, n.role === 'unit' ? 0.38 : 0.16),
    })),
  ]
}
