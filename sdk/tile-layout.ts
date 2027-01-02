import type { Floor, Tiling } from './model.js'
import type { RoomSurfaces, tiledSurfaces } from './surfaces.js'

export interface TileLayout {
  element: string
  room: string
  /** Zero-based source edge. Null for flooring. */
  edge: number | null
  widthMm: number
  heightMm: number
  tileWidthMm: number
  tileHeightMm: number
  /** Full tiles plus pieces to cut, before reuse and reserve. */
  pieces: number
  cuts: number
  reused: number
  /** Visible top course, zero when there is no horizontal joint at the top. */
  topTrimMm: number
  visibleHeightMm: number
  partialCeiling: boolean
  areaOnly: boolean
}

type Rect = { left: number; right: number; bottom: number; top: number }
type Stock = [size: number, count: number][]
const mm = (v: number) => Math.round(v * 1000)
const order = (a: number, b: number) => a - b

// Break only at tile boundaries adjacent to an opening or a terminal cut.
// A large uninterrupted grid therefore needs just one representative cell.
function bands(length: number, pitch: number, limits: number[]) {
  const end = Math.ceil(length / pitch)
  const indices = new Set([0, end, Math.floor(length / pitch)])
  for (const x of limits) {
    indices.add(Math.floor(x / pitch))
    indices.add(Math.ceil(x / pitch))
  }
  const a = [...indices].filter((i) => i >= 0 && i <= end).sort(order)
  return a.slice(1).map((next, i) => ({
    start: a[i]! * pitch,
    end: Math.min(length, (a[i]! + 1) * pitch),
    count: next - a[i]!,
  }))
}

// Subtract openings, keeping a continuous notched piece together. A through
// cut creates independent pieces with different factory edges.
function fragments(cell: Rect, holes: Rect[]) {
  let parts = [cell]
  for (const h of holes) {
    parts = parts.flatMap((p) => {
      const left = Math.max(p.left, h.left),
        right = Math.min(p.right, h.right)
      const bottom = Math.max(p.bottom, h.bottom),
        top = Math.min(p.top, h.top)
      if (left >= right || bottom >= top) return [p]
      return [
        { ...p, right: left },
        { ...p, left: right },
        { left, right, bottom: p.bottom, top: bottom },
        { left, right, bottom: top, top: p.top },
      ].filter((q) => q.left < q.right && q.bottom < q.top)
    })
  }
  const result = []
  while (parts.length) {
    const group = [parts.pop()!]
    for (const a of group) {
      parts = parts.filter((b) => {
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const y = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom)
        if ((x > 0 && y >= 0) || (y > 0 && x >= 0)) {
          group.push(b)
          return false
        }
        return true
      })
    }
    const p = group[0]!
    result.push(group.length === 1 ? p : null) // notches consume a fresh tile
  }
  return result
}

// Two opposite factory edges from one tile. No turning, no corner offcuts,
// no sharing between rooms or walls. Pair small strips with large ones first.
function pairs(a: Stock, b: Stock, span: number) {
  a.sort((x, y) => x[0] - y[0])
  b.sort((x, y) => x[0] - y[0])
  let saved = 0,
    i = 0
  while (i < a.length && b.length) {
    const x = a[i]!,
      y = b.at(-1)!
    if (x[0] + y[0] > span) {
      b.pop()
      continue
    }
    const n = Math.min(x[1], y[1])
    saved += n
    x[1] -= n
    y[1] -= n
    if (!x[1]) i++
    if (!y[1]) b.pop()
  }
  return saved
}

function layout(
  element: string,
  room: string,
  edge: number | null,
  size: [number, number],
  widthMm: number,
  heightMm: number,
  holes: Rect[],
  reuse: boolean,
  visibleHeightMm = heightMm,
  partialCeiling = false,
  areaOnly = false,
): TileLayout {
  const [w, h] = size.map(mm) as [number, number]
  const out: TileLayout = {
    element,
    room,
    edge,
    widthMm,
    heightMm,
    tileWidthMm: w,
    tileHeightMm: h,
    pieces: 0,
    cuts: 0,
    reused: 0,
    topTrimMm: 0,
    visibleHeightMm,
    partialCeiling,
    areaOnly,
  }
  const left: Stock = [],
    right: Stock = [],
    bottom: Stock = [],
    top: Stock = []
  if (areaOnly || !w || !h) return { ...out, areaOnly: true }
  const xs = bands(
    widthMm,
    w,
    holes.flatMap((r) => [r.left, r.right]),
  )
  const ys = bands(
    heightMm,
    h,
    holes.flatMap((r) => [r.top, r.bottom]),
  )
  // Never expand a pathological plan into an unbounded cut list.
  if (xs.length * ys.length * Math.max(1, holes.length) > 500000) return { ...out, areaOnly: true }
  for (const x of xs)
    for (const y of ys) {
      const cell = { left: x.start, right: x.end, bottom: y.start, top: y.end }
      const count = x.count * y.count
      for (const p of fragments(cell, holes)) {
        out.pieces += count
        if (!p) {
          out.cuts += count
          continue
        }
        const u = p.right - p.left,
          v = p.top - p.bottom
        if (u === w && v === h) continue
        out.cuts += count
        if (!reuse) continue
        if (v === h) {
          if (p.left === cell.left) left.push([u, count])
          else if (p.right === cell.left + w) right.push([u, count])
        } else if (u === w) {
          if (p.bottom === cell.bottom) bottom.push([v, count])
          else if (p.top === cell.bottom + h) top.push([v, count])
        }
      }
    }
  out.reused = pairs(left, right, w) + pairs(bottom, top, h)
  if (edge !== null && visibleHeightMm > h && visibleHeightMm % h) {
    const joint = visibleHeightMm - (visibleHeightMm % h)
    // A continuous opening across the whole face can remove the joint.
    const breaks = holes
      .filter((o) => o.bottom <= joint && o.top >= joint)
      .sort((a, b) => a.left - b.left)
    let covered = 0
    for (const o of breaks) if (o.left <= covered) covered = Math.max(covered, o.right)
    if (covered < widthMm) out.topTrimMm = visibleHeightMm % h
  }
  return out
}

export function wallLayout(
  floor: Floor,
  t: Tiling,
  face: ReturnType<typeof tiledSurfaces>[number],
  size: [number, number],
  reuse: boolean,
) {
  const room = floor.rooms.find((r) => r.name === t.room)!
  const ceilings = (floor.ceilings ?? []).filter((c) => c.room === t.room)
  const whole = ceilings.find((c) => Math.abs(c.area - room.area) < 1e-6)
  // Purchase to the authored extent. Check the joint visible below a full false ceiling separately.
  const visible = Math.max(0, Math.min(t.height, (whole?.height ?? floor.height) - t.base))
  return layout(
    floor.name + '.' + t.id,
    t.room,
    face.index,
    size,
    mm(face.edge.length),
    mm(t.height),
    face.holes.map((o) => ({
      left: mm(o.start),
      right: mm(o.end),
      bottom: mm(o.bottom - t.base),
      top: mm(o.top - t.base),
    })),
    reuse,
    mm(visible),
    !!ceilings.length && !whole,
  )
}

export function floorLayout(
  floor: Floor,
  name: string,
  edges: RoomSurfaces['edges'],
  size: [number, number],
  reuse: boolean,
) {
  const xs = edges.map((e) => mm(e.from[0])),
    ys = edges.map((e) => mm(e.from[1]))
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const holes: Rect[] = []
  // Decompose orthogonal concavities into empty rectangles outside the room.
  const levels = [...new Set(ys)].sort(order)
  const simple =
    edges.length <= 256 &&
    edges.every((e) => mm(e.from[0]) === mm(e.to[0]) || mm(e.from[1]) === mm(e.to[1]))
  if (simple)
    for (let i = 1; i < levels.length; i++) {
      const a = levels[i - 1]!,
        b = levels[i]!
      const cuts = edges
        .filter(
          (e) =>
            Math.min(mm(e.from[1]), mm(e.to[1])) <= a && Math.max(mm(e.from[1]), mm(e.to[1])) >= b,
        )
        .map((e) => mm(e.from[0]) - x)
        .sort(order)
      const ends = [0, ...cuts, w]
      for (let j = 1; j < ends.length; j += 2)
        if (ends[j]! > ends[j - 1]!)
          holes.push({ left: ends[j - 1]!, right: ends[j]!, bottom: a - y, top: b - y })
    }
  const s = floor.stair
  if (s?.room === name)
    holes.push({
      left: mm(s.x) - x,
      right: mm(s.x + s.width) - x,
      bottom: mm(s.y) - y,
      top: mm(s.y + s.depth) - y,
    })
  return layout(floor.name + '.' + name, name, null, size, w, h, holes, reuse, h, false, !simple)
}
