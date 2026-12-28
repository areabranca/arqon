import type { Drawing, XY } from './cad.js'

type Role = 'wall' | 'door' | 'window' | 'room'
type Evidence = { id: string; sources: number[]; confidence: 'medium' | 'high'; reason: string }
export type PlanCandidate = Evidence &
  (
    | { kind: 'wall'; from: XY; to: XY; thickness: number; required: string[] }
    | { kind: 'room'; at: XY; size: XY }
    | { kind: 'door' | 'window'; host: string; offset: number; width: number }
  )
export interface PlanReview {
  candidates: PlanCandidate[]
  unresolved: { sources: number[]; reason: string }[]
  omitted: Drawing['omitted']
}
type Strip = {
  vertical: boolean
  start: number
  end: number
  lo: number
  hi: number
  sources: number[]
  role: Exclude<Role, 'room'>
  reason: string
  labelled: boolean
}
const labels: Record<Role, RegExp> = {
  wall: /\b(walls?|paredes?)\b/,
  room: /\b(rooms?|spaces?|salas?|compartimentos?|divisoes|divisao)\b/,
  door: /\b(doors?|portas?)\b/,
  window: /\b(windows?|janelas?)\b/,
}
function roles(name: string) {
  const text = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('_', ' ')
  return (Object.keys(labels) as Role[]).filter((k) => labels[k].test(text))
}
function mm([x, y]: XY): XY {
  if (![x, y].every((n) => Number.isFinite(n) && Math.abs(n) <= 2e6))
    throw Error('Use a local drawing origin')
  return [Math.round(x * 1000), Math.round(y * 1000)]
}
/** Local integer mm. Source indices refer to the supplied drawing, starting at zero. */
export function inferPlan(d: Drawing): PlanReview {
  if (d.entities.length > 512 || (d.blocks?.length ?? 0) > 512)
    throw Error('Select at most 512 entities and 512 block hints')
  const candidates: PlanCandidate[] = [],
    unresolved: PlanReview['unresolved'] = []
  const skip = (sources: number[], reason: string) => {
    unresolved.push({ sources, reason })
  }
  const strips: Strip[] = []
  const lines: {
    i: number
    layer: string
    vertical: boolean
    start: number
    end: number
    axis: number
  }[] = []
  const hints = d.blocks?.map((b) => ({ at: mm(b.at), types: roles(b.name + ' ' + b.layer) })) ?? []
  d.entities.forEach((e, i) => {
    const types = roles(e.layer),
      reject = (why: string) => skip([i], why)
    if (types.length > 1) return reject('conflicting labels')
    const layer = types[0]
    if (e.kind === 'LINE' && (!layer || layer === 'wall')) {
      const [x, y] = mm(e.from),
        [u, v] = mm(e.to)
      if ((x === u) === (y === v)) return reject('non-axis or empty line')
      const vertical = x === u,
        [start, end] = vertical
          ? [Math.min(y, v), Math.max(y, v)]
          : [Math.min(x, u), Math.max(x, u)]
      lines.push({ i, vertical, start, end, layer: e.layer, axis: vertical ? x : y })
      return
    }
    if (e.kind !== 'LWPOLYLINE' || !e.closed || e.points.length < 4 || e.points.length > 5)
      return reject('requires closed rectangle')
    const p = e.points.map(mm)
    if (p.length === 5 && String(p[4]) === String(p[0])) p.pop()
    const xs = p.map((a) => a[0]),
      ys = p.map((a) => a[1])
    if (
      p.length !== 4 ||
      new Set(p.map(String)).size !== 4 ||
      new Set(xs).size !== 2 ||
      new Set(ys).size !== 2 ||
      p.some(([x, y], j) => x !== xs[(j + 1) % 4] && y !== ys[(j + 1) % 4])
    )
      return reject('non-rectangular')
    const x = Math.min(...xs),
      y = Math.min(...ys),
      u = Math.max(...xs),
      v = Math.max(...ys)
    const w = u - x,
      h = v - y,
      vertical = h > w
    if (layer === 'room' || (!layer && Math.min(w, h) >= 1000 && /^(0|default)$/i.test(e.layer))) {
      candidates.push({
        kind: 'room',
        id: 'Room' + i,
        at: [x, y],
        size: [w, h],
        sources: [i],
        confidence: layer ? 'high' : 'medium',
        reason: layer ? 'closed room layer' : 'unlabelled rectangle',
      })
      return
    }
    const evidence = hints
      .filter((b) => b.at[0] >= x && b.at[0] <= u && b.at[1] >= y && b.at[1] <= v)
      .flatMap((b) => b.types.filter((t) => t === 'window' || t === 'door'))
    const role = layer ?? evidence[0]
    if (layer !== 'wall' && evidence.some((t) => t !== role))
      return reject('conflicting block hints')
    if (!role && !/^(0|default)$/i.test(e.layer)) return reject('unknown layer')
    strips.push({
      vertical,
      start: vertical ? y : x,
      end: vertical ? v : u,
      lo: vertical ? x : y,
      hi: vertical ? u : v,
      sources: [i],
      role: role ?? 'wall',
      reason: layer ? 'layer + rectangle' : role ? 'block + footprint' : 'thin rectangle',
      labelled: !!layer,
    })
  })
  const matches = lines.map((a) =>
    lines.filter(
      (b) =>
        a.layer === b.layer &&
        a.vertical === b.vertical &&
        a.start === b.start &&
        a.end === b.end &&
        Math.abs(a.axis - b.axis) >= 60 &&
        Math.abs(a.axis - b.axis) <= 600,
    ),
  )
  lines.forEach((a, i) => {
    const peers = matches[i]!,
      b = peers[0]
    if (!b || peers.length !== 1 || matches[lines.indexOf(b)]!.length !== 1)
      return skip([a.i], b ? 'ambiguous parallels' : 'unpaired line')
    if (a.i < b.i)
      strips.push({
        ...a,
        lo: Math.min(a.axis, b.axis),
        hi: Math.max(a.axis, b.axis),
        sources: [a.i, b.i],
        role: 'wall',
        reason: 'parallel pair',
        labelled: !!roles(a.layer).length,
      })
  })
  const groups = new Map<string, Strip[]>()
  for (const s of strips) {
    const t = s.hi - s.lo
    if (t % 2) {
      skip(s.sources, 'half-mm centre line')
      continue
    }
    if (t < 60 || t > 600 || s.end - s.start <= t) {
      skip(s.sources, 'implausible footprint')
      continue
    }
    const key = [s.vertical, s.lo, s.hi].join('/')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(s)
  }
  function host(parts: Strip[]) {
    const walls = parts.filter((s) => s.role === 'wall'),
      holes = parts.filter((s) => s.role !== 'wall')
    const all = parts.flatMap((s) => s.sources),
      a = walls[0]
    if (!a) return skip(all, 'no matching wall')
    const start = a.start,
      end = walls.at(-1)!.end
    const inset = walls.length === 1 && holes.every((h) => h.start > start && h.end < end)
    const chain =
      parts.every(
        (s, i) =>
          !i ||
          (s.start === parts[i - 1]!.end &&
            (s.role === 'wall') !== (parts[i - 1]!.role === 'wall')),
      ) &&
      parts.at(-1)!.role === 'wall' &&
      parts[0] === a
    if ((!inset && !chain) || holes.some((s, i) => i && s.start <= holes[i - 1]!.end))
      return skip(all, 'ambiguous or overlapping hosts')
    const axis = (a.lo + a.hi) / 2,
      pt = (n: number): XY => (a.vertical ? [axis, n] : [n, axis])
    const id = 'Wall' + a.sources[0]
    const openings = holes.map((h) => ({
      kind: h.role as 'window' | 'door',
      id: (h.role === 'door' ? 'Door' : 'Window') + h.sources[0],
      host: id,
      offset: h.start - start,
      width: h.end - h.start,
      sources: h.sources,
      confidence: h.labelled ? ('high' as const) : ('medium' as const),
      reason: h.reason,
    }))
    candidates.push(
      {
        kind: 'wall',
        id,
        from: pt(start),
        to: pt(end),
        thickness: a.hi - a.lo,
        sources: walls.flatMap((s) => s.sources),
        reason: inset ? a.reason : 'joined through openings',
        confidence: inset && a.labelled ? 'high' : 'medium',
        required: inset ? [] : openings.map((o) => o.id),
      },
      ...openings,
    )
  }
  for (const group of groups.values()) {
    let parts: Strip[] = [],
      end = -Infinity
    for (const s of group.sort((a, b) => a.start - b.start)) {
      if (parts.length && s.start > end) {
        host(parts)
        parts = []
      }
      parts.push(s)
      end = Math.max(end, s.end)
    }
    host(parts)
  }
  // Only infer a missing room from four complete, unpartitioned centre lines.
  const walls = candidates.filter(
    (c): c is Extract<PlanCandidate, { kind: 'wall' }> => c.kind === 'wall',
  )
  const horizontal = walls.filter((w) => w.from[1] === w.to[1])
  const vertical = new Map(
    walls.filter((w) => w.from[0] === w.to[0]).map((w) => [String([...w.from, w.to[1]]), w]),
  )
  for (const south of horizontal)
    for (const north of horizontal) {
      const [x, y] = south.from,
        u = south.to[0],
        v = north.from[1]
      if (y >= v || north.from[0] !== x || north.to[0] !== u) continue
      const west = vertical.get(String([x, y, v])),
        east = vertical.get(String([u, y, v]))
      if (!west || !east) continue
      const left = x + west.thickness / 2,
        bottom = y + south.thickness / 2
      const right = u - east.thickness / 2,
        top = v - north.thickness / 2
      if (right - left < 600 || top - bottom < 600) continue
      if (
        candidates.some((c) => {
          if (c.kind === 'room')
            return (
              c.at[0] < right &&
              c.at[0] + c.size[0] > left &&
              c.at[1] < top &&
              c.at[1] + c.size[1] > bottom
            )
          if (c.kind !== 'wall') return false
          return c.from[0] < right && c.to[0] > left && c.from[1] < top && c.to[1] > bottom
        })
      )
        continue
      candidates.push({
        kind: 'room',
        id: 'Room' + south.sources[0],
        sources: [south, east, north, west].flatMap((w) => w.sources),
        at: [left, bottom],
        size: [right - left, top - bottom],
        confidence: 'medium',
        reason: 'four enclosing walls',
      })
    }
  return { candidates, unresolved, omitted: { ...d.omitted } }
}
export const planDefaults = { wall: 2700, door: 2100, window: 1200, sill: 900 } as const
/** Recompute from the original drawing so labels or caller-provided geometry cannot inject source. */
export function planSource(
  d: Drawing,
  accepted: string[],
  heights: Record<keyof typeof planDefaults, number> = planDefaults,
) {
  const ids = new Set(accepted),
    items = inferPlan(d).candidates.filter((c) => ids.has(c.id))
  if (!items.length || items.length !== accepted.length || ids.size !== items.length)
    throw Error('Select distinct known candidates')
  for (const k of Object.keys(planDefaults) as (keyof typeof planDefaults)[]) {
    const n = heights[k]
    if (!Number.isInteger(n) || n < (k === 'sill' ? 0 : 1) || n > 30000)
      throw Error('Invalid height in mm')
  }
  const pt = ([x, y]: XY) => '(' + x + ' mm,' + y + ' mm)'
  const rank = { room: 0, wall: 1, door: 2, window: 2 }
  const rows = items
    .sort((a, b) => rank[a.kind] - rank[b.kind])
    .map((c) => {
      let body
      if (c.kind === 'wall') {
        if (c.required.some((id) => !ids.has(id)))
          throw Error('Include the openings joining ' + c.id)
        body = 'from ' + pt(c.from) + ' to ' + pt(c.to) + ' thickness ' + c.thickness + ' mm'
      } else if (c.kind === 'room') body = 'at ' + pt(c.at) + ' size ' + pt(c.size)
      else {
        if (!ids.has(c.host)) throw Error('Include host ' + c.host)
        if (heights[c.kind] + (c.kind === 'door' ? 0 : heights.sill) > heights.wall)
          throw Error('Opening exceeds wall height')
        body =
          'host ' +
          c.host +
          ' offset ' +
          c.offset +
          ' mm width ' +
          c.width +
          ' mm height ' +
          heights[c.kind] +
          ' mm' +
          (c.kind === 'window' ? ' sill ' + heights.sill + ' mm' : '')
      }
      return '    ' + c.kind + ' ' + c.id + ' { ' + body + ' }'
    })
  return (
    '// @arqon 1\nbuilding Converted {\n  floor Ground {\n    height ' +
    heights.wall +
    ' mm construction explicit\n' +
    rows.join('\n') +
    '\n  }\n}\n'
  )
}
