import type { RoomSurfaces } from './surfaces.js'
import type { TilePattern } from './tile-layout.js'

/** Right angles retain the original layout convention: swap the dimensions
 * for a quarter turn and keep the origin at the lower left of the piece. */
export function tileAngle(degrees: number) {
  const turn = degrees % 360
  const swap = Math.abs(turn % 180) === 90
  const angle = turn % 90 === 0 ? 0 : turn
  const radians = (angle * Math.PI) / 180
  return { swap, angle, cos: Math.cos(radians), sin: Math.sin(radians) }
}

const mm = (v: number) => Math.round(v * 1000)
/** Start a course along each finished edge, with the tile on the room side.
 * The rounded vertices must be identical to those used by floorLayout. */
export function floorAlignments(
  edges: RoomSurfaces['edges'],
  [width, height]: [number, number],
  jointMm: number,
): TilePattern[] {
  const xs = edges.map((e) => mm(e.from[0])),
    ys = edges.map((e) => mm(e.from[1]))
  const minX = Math.min(...xs),
    minY = Math.min(...ys)
  const clockwise = edges.reduce((sum, e) => sum + e.from[0] * e.to[1] - e.to[0] * e.from[1], 0) < 0
  const w = Math.max(...xs) - minX,
    h = Math.max(...ys) - minY
  // Orthogonal grids always start at the lower left. Move a joint to the
  // outside when starting from the right or top of the room.
  const backwards = (pos: number, span: number, limit: number) =>
    pos >= span ? pos - span : Math.min(limit, Math.round((pos + jointMm) * 10) / 10)
  return edges.map((edge, i) => {
    const alignSide = i + 1
    const [a, b] = clockwise ? [edge.to, edge.from] : [edge.from, edge.to]
    const x = mm(a[0]) - minX,
      y = mm(a[1]) - minY
    const dx = mm(b[0]) - mm(a[0]),
      dy = mm(b[1]) - mm(a[1])
    if (!dx || !dy) {
      const backwardsX = dx < 0 || dy > 0
      const backwardsY = dx < 0 || dy < 0
      return {
        xMm: backwardsX ? backwards(x, dx ? width : height, w) : x,
        yMm: backwardsY ? backwards(y, dy ? width : height, h) : y,
        rotation: dx ? 0 : 90,
        jointMm,
        alignSide,
      }
    }
    return { xMm: x, yMm: y, rotation: (Math.atan2(dy, dx) * 180) / Math.PI, jointMm, alignSide }
  })
}

export function floorPattern(
  edges: RoomSurfaces['edges'],
  sizeMm: [number, number],
  pattern: TilePattern | undefined,
) {
  if (!pattern?.alignSide) return pattern
  // Retain the last explicit placement if the referenced side no longer exists.
  return floorAlignments(edges, sizeMm, pattern.jointMm)[pattern.alignSide - 1] ?? pattern
}
