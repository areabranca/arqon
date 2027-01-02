import type { Floor, Tiling } from './model.js'
import type { RoomSurfaces, tiledSurfaces } from './surfaces.js'

/** Tile origins are lower-left tile corners, local to the finished face, in mm. */
export interface TilePattern {
  xMm: number
  yMm: number
  rotation: 0 | 90
  jointMm: number
}
export const defaultPattern: TilePattern = { xMm: 0, yMm: 0, rotation: 0, jointMm: 0 }
export type TilePatterns = ReadonlyMap<string, TilePattern>
export const surfaceKey = (element: string, edge: number | null) =>
  element + '/' + (edge === null ? 'floor' : edge + 1)

export function validPattern(p: unknown): p is TilePattern {
  if (!p || typeof p !== 'object') return false
  const { xMm: x, yMm: y, rotation, jointMm: g } = p as TilePattern
  return (
    (rotation === 0 || rotation === 90) &&
    [x, y, g].every(
      (v) => typeof v === 'number' && Number.isSafeInteger(v * 10) && v >= 0 && v <= 1e8,
    ) &&
    g <= 50
  )
}

export type TileRect = { left: number; right: number; bottom: number; top: number }
/** Adjacent tiles with the same treatment form a single region on the drawing. */
export type TileRegion = TileRect & { cut: boolean }
export interface TileLayout {
  element: string
  room: string
  /** Zero-based source edge. Null for flooring. */
  edge: number | null
  widthMm: number
  heightMm: number
  /** Piece dimensions after applying the selected rotation. */
  tileWidthMm: number
  tileHeightMm: number
  pattern: TilePattern
  holes: TileRect[]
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

type Rect = TileRect
type Stock = [size: number, count: number][]
const mm = (v: number) => Math.round(v * 1000)
const order = (a: number, b: number) => a - b

/** Centres the fewest courses that cover the span, avoiding two small end cuts. */
export function centredOrigin(span: number, piece: number, joint: number) {
  const pitch = Math.round((piece + joint) * 10)
  const n = Math.ceil(Math.round((span + joint) * 10) / pitch)
  if (n <= 1 || n * pitch === Math.round((span + joint) * 10)) return 0
  return Math.round((Math.round((span + joint) * 10) - (n - 2) * pitch) / 2) / 10
}

// Work in tenths of a millimetre so a 1.5 mm joint never creates phantom pieces.
// Keep the original bounds for factory edges on the first, clipped tile. Split
// repetitions only at openings and perimeter cuts, even for mosaic-sized tiles.
function bands(length: number, size: number, origin: number, gap: number, limits: number[]) {
  const pitch = size + gap
  const first = Math.floor((-origin - size) / pitch) + 1
  const end = Math.ceil((length - origin) / pitch)
  const indices = new Set([first, end])
  for (const x of [0, length, ...limits]) {
    const i = Math.floor((x - origin) / pitch)
    indices.add(i)
    indices.add(i + 1)
  }
  const a = [...indices].filter((i) => i >= first && i <= end).sort(order)
  return a.slice(1).map((next, i) => {
    const start = origin + a[i]! * pitch
    return {
      start,
      end: start + size,
      count: next - a[i]!,
      last: origin + (next - 1) * pitch + size,
    }
  })
}

/** Boundary piece lengths in the bounding rectangle. Zero means the edge hits grout. */
export function tileEnds(span: number, piece: number, origin: number, gap: number) {
  const length = Math.round(span * 10)
  const runs = bands(
    length,
    Math.round(piece * 10),
    Math.round(origin * 10),
    Math.round(gap * 10),
    [],
  )
  const a = runs[0],
    b = runs.at(-1)
  return {
    first: a && a.start <= 0 ? Math.min(length, a.end) / 10 : 0,
    last: b && b.last >= length ? (length - Math.max(0, b.last - Math.round(piece * 10))) / 10 : 0,
  }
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
  patterns?: TilePatterns,
  visibleHeightMm = heightMm,
  partialCeiling = false,
  areaOnly = false,
): TileLayout {
  const pattern = patterns?.get(surfaceKey(element, edge)) ?? defaultPattern
  return arrangeTiles(
    {
      element,
      room,
      edge,
      widthMm,
      heightMm,
      holes,
      tileWidthMm: mm(size[0]),
      tileHeightMm: mm(size[1]),
      pattern: defaultPattern,
      pieces: 0,
      cuts: 0,
      reused: 0,
      topTrimMm: 0,
      visibleHeightMm,
      partialCeiling,
      areaOnly,
    },
    pattern,
    reuse,
  )
}

/** The drawing and the order use the same clipping, offsets and factory edges. */
export function arrangeTiles(
  source: TileLayout,
  pattern: TilePattern,
  reuse: boolean,
  regions?: TileRegion[],
): TileLayout {
  if (!validPattern(pattern)) throw new RangeError('Invalid tile layout')
  const flip = source.pattern.rotation !== pattern.rotation
  const out: TileLayout = {
    ...source,
    pattern,
    tileWidthMm: flip ? source.tileHeightMm : source.tileWidthMm,
    tileHeightMm: flip ? source.tileWidthMm : source.tileHeightMm,
    pieces: 0,
    cuts: 0,
    reused: 0,
    topTrimMm: 0,
  }
  if (out.areaOnly) return { ...out, pieces: source.pieces }
  const width = out.widthMm * 10,
    height = out.heightMm * 10,
    visible = out.visibleHeightMm * 10
  const w = out.tileWidthMm * 10,
    h = out.tileHeightMm * 10,
    g = pattern.jointMm * 10
  const left: Stock = [],
    right: Stock = [],
    bottom: Stock = [],
    top: Stock = []
  if (!w || !h || g >= Math.min(w, h)) return { ...out, areaOnly: true }
  const holes = out.holes.map((r) => ({
    left: r.left * 10,
    right: r.right * 10,
    bottom: r.bottom * 10,
    top: r.top * 10,
  }))
  const xs = bands(
    width,
    w,
    pattern.xMm * 10,
    g,
    holes.flatMap((r) => [r.left, r.right]),
  )
  const ys = bands(
    height,
    h,
    pattern.yMm * 10,
    g,
    holes.flatMap((r) => [r.top, r.bottom]),
  )
  if (xs.length * ys.length * Math.max(1, holes.length) > 500000) return { ...out, areaOnly: true }
  for (const x of xs)
    for (const y of ys) {
      const cell = {
        left: Math.max(0, x.start),
        right: Math.min(width, x.end),
        bottom: Math.max(0, y.start),
        top: Math.min(height, y.end),
      }
      const count = x.count * y.count
      const parts = fragments(cell, holes)
      if (!parts.length) continue
      const before = out.cuts
      for (const p of parts) {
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
          if (p.left === x.start) left.push([u, count])
          else if (p.right === x.end) right.push([u, count])
        } else if (u === w) {
          if (p.bottom === y.start) bottom.push([v, count])
          else if (p.top === y.end) top.push([v, count])
        }
      }
      regions?.push({
        left: cell.left / 10,
        right: Math.min(width, x.last) / 10,
        bottom: cell.bottom / 10,
        top: Math.min(height, y.last) / 10,
        cut: out.cuts > before,
      })
    }
  out.reused = pairs(left, right, w) + pairs(bottom, top, h)
  if (out.edge !== null && visible > 0) {
    const row = tileEnds(out.visibleHeightMm, out.tileHeightMm, pattern.yMm, pattern.jointMm).last
    const joint = visible - row * 10
    if (row > 0 && row < out.tileHeightMm && joint > g) {
      // A continuous opening across the whole face can remove the joint.
      const breaks = holes
        .filter((o) => o.bottom <= joint && o.top >= joint)
        .sort((a, b) => a.left - b.left)
      let covered = 0
      for (const o of breaks) if (o.left <= covered) covered = Math.max(covered, o.right)
      if (covered < width) out.topTrimMm = row
    }
  }
  return out
}

export function wallLayout(
  floor: Floor,
  t: Tiling,
  face: ReturnType<typeof tiledSurfaces>[number],
  size: [number, number],
  reuse: boolean,
  patterns?: TilePatterns,
) {
  const room = floor.rooms.find((r) => r.name === t.room)!
  // Look at the wall from inside the room. When the boundary is traversed
  // anticlockwise its directed edge runs right to left in that elevation.
  const reverse =
    room.boundary.reduce((sum, [x, y], i, ring) => {
      const [u, v] = ring[(i + 1) % ring.length]!
      return sum + x * v - y * u
    }, 0) > 0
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
      left: mm(reverse ? face.edge.length - o.end : o.start),
      right: mm(reverse ? face.edge.length - o.start : o.end),
      bottom: mm(o.bottom - t.base),
      top: mm(o.top - t.base),
    })),
    reuse,
    patterns,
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
  patterns?: TilePatterns,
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
  return layout(
    floor.name + '.' + name,
    name,
    null,
    size,
    w,
    h,
    holes,
    reuse,
    patterns,
    h,
    false,
    !simple,
  )
}
