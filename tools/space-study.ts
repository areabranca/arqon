import type { Model } from '../sdk/model.js'

interface Reference {
  key: string
  id: string
  name: string
  usage: string
  net: number
  points: number[][]
  z: number
  height: number
}

// Ignore winding and first vertex, but never accept a translated equal-area room.
function sameRing(points: number[][], ring: [number, number][]) {
  if (points.length !== ring.length) return false
  const actual = ring.map(([x, y]) => Math.round(x * 1000) + ',' + Math.round(y * 1000))
  const first = actual.indexOf(points[0]!.join(','))
  return (
    first >= 0 &&
    [1, -1].some((dir) =>
      points.every(
        (p, i) => p.join(',') === actual[(first + dir * i + points.length) % points.length],
      ),
    )
  )
}

export function compareSpaces(model: Model, reference: Reference[]) {
  const rooms = new Map(
    model.floors.flatMap((f) =>
      f.rooms.map((room) => [f.name + '.' + room.name, { room, f }] as const),
    ),
  )
  const expected = new Set(reference.map((r) => r.key))
  if (
    !reference.length ||
    expected.size !== reference.length ||
    new Set(reference.map((r) => r.id)).size !== reference.length
  )
    throw Error('Invalid reference identities')
  const rows = reference.map(({ points, z, height, ...r }) => {
    const current = rooms.get(r.key)
    const issues: string[] = []
    if (!current) issues.push('Missing')
    else {
      const { room, f } = current
      if (room.kind !== 'room') issues.push('Type')
      if (!sameRing(points, room.boundary)) issues.push('Outline')
      if (Math.abs(room.area - r.net) > 0.01) issues.push('Area')
      if (Math.round(f.elevation * 1000) !== z || Math.round(f.height * 1000) !== height)
        issues.push('Level or height')
    }
    return { ...r, actual: current?.room.area ?? null, issues }
  })
  const extra = [...rooms.keys()].filter((k) => !expected.has(k))
  return {
    rows,
    extra,
    matched: rows.filter((r) => !r.issues.length).length,
    net: reference.reduce((a, r) => a + r.net, 0),
    actual: [...rooms.values()].reduce((a, r) => a + r.room.area, 0),
  }
}
