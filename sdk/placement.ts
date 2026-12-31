import type { Model, Opening, Wall } from './model.js'
import { openingDetail, curtainOffset, CURTAIN } from './details.js'
import { infill } from './masonry.js'

export type PlacementSpec = {
  target: string
  face: 'exterior' | 'interior'
  setbackMm: number
  depthMm: number
  subframeMm?: number
  sealMm?: number
  flashingMm?: number
  projectionMm?: number
  dripMm?: number
}
// Local mm from the rough opening start, exterior face, and sill respectively.
type Piece = {
  kind: 'subframe' | 'seal' | 'flashing' | 'drip'
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
}
const mm = (v: number) => Math.round(v * 1000)
export const placementSign = (w: Wall) => (/[.](north|west)$/.test(w.sides[0]!) ? -1 : 1)
const store = new WeakMap<Opening, ReturnType<typeof resolve>>()
export const placement = (o: Opening) => store.get(o)
const fields = [
  'setbackMm',
  'depthMm',
  'subframeMm',
  'sealMm',
  'flashingMm',
  'projectionMm',
  'dripMm',
]
function resolve(m: Model, spec: PlacementSpec, line: number) {
  if (
    !spec ||
    typeof spec.target !== 'string' ||
    !['exterior', 'interior'].includes(spec.face) ||
    Object.keys(spec).some((k) => !['target', 'face', ...fields].includes(k)) ||
    !Number.isInteger(spec.depthMm) ||
    !Number.isInteger(spec.setbackMm) ||
    spec.depthMm <= 0 ||
    Object.entries(spec).some(
      ([k, v]) => fields.includes(k) && (!Number.isSafeInteger(v) || +v < 0 || +v > 5000),
    )
  )
    throw Error('Use a face, whole mm and positive profile depth')
  const [floor, wall, id] = spec.target.split('/')
  const f = m.floors.find((q) => q.name === floor),
    w = f?.walls.find((q) => q.id === wall),
    o = w?.openings.find((q) => q.id === id)
  if (!f || !w || !o || !infill(w) || spec.target !== floor + '/' + wall + '/' + id)
    throw Error('Expected one placement per mapped masonry opening')
  const {
    depthMm: depth,
    setbackMm,
    subframeMm: sub = 0,
    sealMm: seal = 0,
    flashingMm: g = 0,
    projectionMm: projection = 0,
    dripMm: drop = 0,
  } = spec
  const thickness = mm(w.thickness),
    outerMm = spec.face === 'exterior' ? setbackMm : thickness - setbackMm - depth
  const innerMm = thickness - outerMm - depth,
    stopMm = outerMm - sub - seal
  if (stopMm < 0 || innerMm < 0) throw Error('Frame, seal and subframe must fit within wall')
  const width = mm(o.width),
    height = mm(o.height),
    profile = openingDetail(o).frame * 1000
  const sill = f.sills?.find((s) => s.host === o.id && s.wall === wall)
  const sign = placementSign(w)
  const overhang = sill ? mm(sill.depth / 2 - sign * sill.across - w.thickness / 2) : 0
  if (g || projection || drop) {
    if (
      !g ||
      !projection ||
      !drop ||
      !sill?.embedded ||
      g >= profile ||
      drop >= mm(o.sill) ||
      projection - g < overhang
    )
      throw Error(
        'Folded flashing needs an embedded sill, a thin sheet and a drip clear of the sill nose',
      )
  }
  const pieces: Piece[] = []
  function ring(kind: 'seal' | 'subframe', y: number, d: number) {
    if (!d) return
    const bottom = o!.kind === 'window' ? profile : 0
    for (const x of [0, width - profile])
      pieces.push({ kind, x, y, z: 0, width: profile, depth: d, height })
    for (const z of bottom ? [0, height - profile] : [height - profile])
      pieces.push({ kind, x: profile, y, z, width: width - 2 * profile, depth: d, height: profile })
  }
  ring('subframe', outerMm - sub, sub)
  ring('seal', stopMm, seal)
  if (g) {
    pieces.push({
      kind: 'flashing',
      x: 0,
      y: -projection,
      z: 0,
      width,
      depth: projection + stopMm,
      height: g,
    })
    pieces.push({ kind: 'drip', x: 0, y: -projection, z: -drop, width, depth: g, height: drop })
  }
  const shutters = (f.shutters ?? [])
    .filter((s) => s.host === o.id && s.wall === wall)
    .map((s) => {
      const start = thickness / 2 + sign * curtainOffset(s, w.thickness) * 1000 - CURTAIN * 500
      const end = start + CURTAIN * 1000
      const boxStart = thickness / 2 + sign * s.boxOffset * 1000 - s.boxDepth * 500
      const boxEnd = boxStart + s.boxDepth * 1000
      const clear = (lo: number, hi: number) =>
        Math.round(Math.max(lo - outerMm - depth, stopMm - hi) * 1000) / 1000
      return {
        id: s.id,
        boxClearanceMm: clear(boxStart, boxEnd),
        curtainClearanceMm: clear(start, end),
        closed: s.closed,
        review:
          clear(start, end) < 0 ||
          clear(boxStart, boxEnd) < 0 ||
          (g > 0 && start < stopMm && end > -projection),
      }
    })
  return {
    line,
    spec,
    side: w.sides[0]!.split('.').pop()!,
    outerMm,
    innerMm,
    stopMm,
    centreMm: outerMm + depth / 2 - thickness / 2,
    profileMm: profile,
    perimeterMm: 2 * height + (o.kind === 'window' ? 2 : 1) * width,
    pieces,
    shutters,
  }
}
export function attachPlacements(m: Model, source: string) {
  for (const [index, text] of source.split('\n').entries()) {
    const match = text.match(/^\s*\/\/\s*@placement\b(.*)$/)
    if (!match) continue
    try {
      const row = resolve(m, JSON.parse(match[1]!), index + 1)
      const [floor, wall, id] = row.spec.target.split('/')
      const o = m.floors
        .find((f) => f.name === floor)!
        .walls.find((w) => w.id === wall)!
        .openings.find((o) => o.id === id)!
      if (store.has(o)) throw Error('Duplicate placement')
      store.set(o, row)
    } catch (e) {
      throw Error('@placement at line ' + (index + 1) + ' · ' + String(e))
    }
  }
}
