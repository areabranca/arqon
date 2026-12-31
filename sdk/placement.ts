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
  slopePct?: number
  endDamMm?: number
  boxFrontMm?: number
  boxRearMm?: number
  railMm?: number
  hatchMm?: number
  lapMm?: number
  guideMm?: number
  stopGapMm?: number
}
// Local mm from the rough opening start, exterior face, and sill respectively.
type Piece = {
  kind:
    | 'boxFinish'
    | 'boxFront'
    | 'boxRear'
    | 'rail'
    | 'hatch'
    | 'headSheet'
    | 'subframe'
    | 'seal'
    | 'flashing'
    | 'drip'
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
  'slopePct',
  'endDamMm',
  'boxFrontMm',
  'boxRearMm',
  'railMm',
  'hatchMm',
  'lapMm',
  'guideMm',
  'stopGapMm',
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
      ([k, v]) =>
        fields.includes(k) &&
        ((k === 'slopePct'
          ? typeof v !== 'number' || !Number.isFinite(v)
          : !Number.isSafeInteger(v)) ||
          +v < 0 ||
          +v > 5000),
    )
  )
    throw Error('Use a face, whole mm, positive profile depth and non-negative slope percentage')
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
  const slope = spec.slopePct ?? 0,
    dam = spec.endDamMm ?? 0,
    guide = spec.guideMm ?? 0,
    stop = spec.stopGapMm ?? 0
  const projectedFallMm = ((projection + stopMm) * slope) / 100
  const stoneFallMm = ((overhang + stopMm) * slope) / 100
  if (slope || dam) {
    if (
      !g ||
      !slope ||
      !sill ||
      stoneFallMm >= mm(sill.thickness) ||
      drop + projectedFallMm >= mm(o.sill) ||
      dam + g > profile ||
      2 * g >= width
    )
      throw Error(
        'Expected positive outward fall, a folded tray, remaining stone and clear end dams',
      )
  }
  if ((guide || stop) && !f.shutters?.some((s) => s.host === id && s.wall === wall))
    throw Error('Travel settings require a shutter')
  if (2 * guide >= width || stop >= height) throw Error('Travel limits leave no curtain')
  const drainage = slope
    ? {
        slopePct: slope,
        endDamMm: dam,
        overhangMm: overhang,
        runMm: projection + stopMm,
        projectedFallMm,
        stoneFallMm,
        noseMm: mm(sill!.thickness) - stoneFallMm,
        stoneVolumeM3:
          sill!.width * (sill!.depth * sill!.thickness - ((overhang + stopMm) * stoneFallMm) / 2e6),
      }
    : null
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
  if (g && !drainage) {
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
  const {
    boxFrontMm: front = 0,
    boxRearMm: rear = 0,
    railMm: rail = 0,
    hatchMm: hatch = 0,
    lapMm: lap = 0,
  } = spec
  const detailed = !!(front || rear || rail || hatch || lap)
  const hosts = f.shutters?.filter((s) => s.host === id && s.wall === wall) ?? []
  if (
    detailed &&
    (hosts.length !== 1 || hosts[0]?.mount !== 'wall' || hosts[0]?.shutterType !== 'roller')
  )
    throw Error('Box details require one recessed roller shutter')
  const shutters = hosts.map((s) => {
    const original = thickness / 2 + sign * curtainOffset(s, w.thickness) * 1000 - CURTAIN * 500

    const boxStart = thickness / 2 + sign * s.boxOffset * 1000 - s.boxDepth * 500
    const boxEnd = boxStart + s.boxDepth * 1000
    const clear = (lo: number, hi: number) =>
      Math.round(Math.max(lo - outerMm - depth, stopMm - hi) * 1000) / 1000
    let y = 0
    const insulation = infill(w)!.report.layers.flatMap((layer) => {
      const a = y
      y += layer.mm
      if (!['eps', 'xps'].includes(layer.kind)) return []
      const cutMm = Math.max(0, Math.min(y, boxEnd) - Math.max(a, boxStart))
      return [
        {
          material: layer.material,
          layer: layer.index + 1,
          cutMm,
          remainingMm: layer.mm - cutMm,
        },
      ]
    })
    const issues: string[] = []
    const layer = infill(w)!.report.layers.findIndex((l) => l.kind === 'eps' || l.kind === 'xps')
    const skin = front
      ? infill(w)!
          .report.layers.slice(0, layer)
          .reduce((sum, l) => sum + l.mm, 0)
      : 0
    const coreStart = skin + front,
      coreEnd = mm(s.boxDepth) - rear
    const start = front ? coreStart + 5 : original,
      end = start + CURTAIN * 1000
    const h = mm(s.boxHeight)
    if (detailed) {
      if (
        front &&
        infill(w)!
          .report.layers.slice(0, layer)
          .some((l) => l.kind !== 'finish')
      )
        throw Error('Front lining requires exterior insulation behind finishes only')
      if (
        Math.abs(boxStart) > 1e-6 ||
        ((front || rear) && layer < 0) ||
        rail > guide ||
        start < coreStart ||
        end > coreEnd ||
        hatch >= h ||
        (hatch && coreEnd <= end + 5)
      )
        throw Error('Check insulation layer, roller space, guide clearance and underside panel')
      if (
        lap &&
        (o.offset * 1000 < lap ||
          (w.end - w.start - o.offset - o.width) * 1000 < lap ||
          mm(f.height - (w.baseOffset ?? 0) - o.sill - o.height - s.boxHeight) < lap)
      )
        throw Error('Head membrane exceeds wall')
      const panel = (kind: Piece['kind'], y: number, depth: number, z = height, t = h) => {
        if (depth) pieces.push({ kind, x: 0, y, z, width, depth, height: t })
      }
      panel('boxFinish', 0, skin)
      panel('boxFront', skin, front)
      panel('boxRear', coreEnd, rear)
      if (hatch) {
        panel('hatch', end + 5, coreEnd - end - 5, height, hatch)
        if (coreEnd > stopMm) issues.push('access')
      }
      if (rail)
        for (const x of [guide - rail, width - guide])
          pieces.push({
            kind: 'rail',
            x,
            y: start,
            z: stop,
            width: rail,
            depth: end - start,
            height: height - stop,
          })
      if (lap)
        pieces.push({
          kind: 'headSheet',
          x: -lap,
          y: -1,
          z: height,
          width: width + 2 * lap,
          depth: 1,
          height: h + lap,
        })
    }
    const restoredMm = front ? Math.min(front, insulation[0]!.cutMm) : 0
    const missingMm = insulation.reduce((a, l) => a + l.cutMm, 0) - restoredMm
    if (detailed && missingMm > 1e-6) issues.push('insulation')
    const lining = detailed
      ? {
          front,
          rear,
          skin,
          rail,
          hatch,
          lap,
          restoredMm,
          missingMm,
          material: insulation[0]?.material,
          accessDepthMm: hatch ? coreEnd - end - 5 : 0,
        }
      : null
    if (s.mount === 'wall' && (start < boxStart - 1e-6 || end > boxEnd + 1e-6))
      issues.push('guide-box')
    if (clear(start, end) < 0) issues.push('frame')
    if (s.mount !== 'wall' && clear(boxStart, boxEnd) < 0) issues.push('box')
    if (g && start < stopMm && end > -projection) {
      const high = g - ((stopMm - Math.min(stopMm, end)) * slope) / 100
      if (stop < high) issues.push('tray')
      if (dam && guide < g && stop < high + dam) issues.push('end-dam')
    }
    return {
      id: s.id,
      mount: s.mount,
      lining,
      coreDepthMm: detailed ? coreEnd - coreStart : mm(s.boxDepth),
      coreOffset: detailed ? (sign * (coreStart + coreEnd - thickness)) / 2000 : s.boxOffset,
      laneOffset: (sign * (start + end - thickness)) / 2000,
      issues,
      insulation,
      boxDepthMm: mm(s.boxDepth),
      boxWidthMm: mm(s.width),
      startMm: start,
      endMm: end,
      boxStartMm: boxStart,
      boxEndMm: boxEnd,
      travelMm: height - stop,
      dropMm: ((height - stop) * s.closed) / 100,
      widthMm: width - 2 * guide,
      boxHeightMm: mm(s.boxHeight),
      boxClearanceMm: clear(boxStart, boxEnd),
      curtainClearanceMm: clear(start, end),
      closed: s.closed,
      review: issues.length > 0,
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
    drainage,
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
