import {attachSiteWalls} from './site-walls.js'
import {attachSkylights} from './skylights.js'
import {attachPlacements,placement} from './placement.js'
import {grading} from './terrain-grid.js'
import { attachMembranes } from './membranes.js'
import type { Model, Result, Wall } from './model.js'
import { thermal, insulation } from './thermal.js'
import { connections, footings } from './supports.js'
import { renderFrame } from './junctions.js'
import { slabs } from './details.js'
import { authored, type ReturnPiece } from './return-data.js'
import clip from 'polygon-clipping'

export type Spec = { target: string; mm?: number }
type Box = Pick<ReturnPiece, 'x' | 'y' | 'z' | 'width' | 'height' | 'depth'>
type Rect = Pick<Box, 'x' | 'y' | 'width' | 'depth'>
const eps = 1e-7
function overlap(a: Box, b: Box) {
  return (
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > eps &&
    Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y) > eps &&
    Math.min(a.z + a.height, b.z + b.height) - Math.max(a.z, b.z) > eps
  )
}
function span(w: Wall, start: number, end: number, lo: number, hi: number): Rect {
  return w.alongX
    ? { x: start, y: lo, width: end - start, depth: hi - lo }
    : { x: lo, y: start, width: hi - lo, depth: end - start }
}
export function readReturns(source: string) {
  const rows = new Map<string, Spec & { line: number }>()
  for (const [i, s] of source.split(/\r?\n/).entries()) {
    if (!/^\s*\/\/\s*@return\b/.test(s)) continue
    let spec: Spec
    try {
      spec = JSON.parse(s.replace(/^\s*\/\/\s*@return\s*/, ''))
    } catch {
      throw Error('Invalid @return JSON at line ' + (i + 1))
    }
    if (
      !spec ||
      typeof spec.target !== 'string' ||
      !spec.target ||
      Object.keys(spec).some((k) => !['target', 'mm'].includes(k)) ||
      ('mm' in spec && (!Number.isFinite(spec.mm) || spec.mm! <= 0))
    )
      throw Error('Invalid @return at line ' + (i + 1))
    if (rows.has(spec.target)) throw Error('Duplicate return ' + spec.target)
    if (rows.size >= 256) throw Error('Maximum 256 returns')
    rows.set(spec.target, { ...spec, line: i + 1 })
  }
  return rows
}
export function resolveReturns(m: Model, source: string) {
  const specs = readReturns(source)
  if (!specs.size) return []
  const geometry = connections(m, footings(source))
  const report = thermal(m, insulation(source), geometry)
  const pieces: ReturnPiece[] = []
  const obstacles: { id: string; box: Box }[] = []
  const decks: { z: number; top: number; shape: clip.Polygon; id: string }[] = []
  for (const f of m.floors) {
    const plates = slabs(f)
    for (const d of plates.length
      ? plates
      : f.rooms
          .filter((r) => r.kind === 'room')
          .map((r) => ({ geometry: { boundary: r.boundary, voids: [] }, thickness: f.slab }))) {
      decks.push({
        z: f.elevation - d.thickness,
        top: f.elevation,
        shape: [d.geometry.boundary, ...d.geometry.voids],
        id: f.name + '/slab',
      })
    }
    for (const w of f.walls) {
      const z = f.elevation + (w.baseOffset ?? 0)
      for (const s of w.solids)
        obstacles.push({
          id: w.id,
          box: {
            ...span(w, s.start, s.end, w.axis - w.thickness / 2, w.axis + w.thickness / 2),
            z: z + s.bottom,
            height: s.top - s.bottom,
          },
        })
      for (const trim of f.sills ?? [])
        if (trim.wall === w.id) {
          const c = w.axis + (w.alongX ? 1 : -1) * trim.across
          obstacles.push({
            id: trim.id,
            box: {
              ...span(
                w,
                w.start + trim.offset,
                w.start + trim.offset + trim.width,
                c - trim.depth / 2,
                c + trim.depth / 2,
              ),
              z: z + trim.top - trim.thickness,
              height: trim.thickness,
            },
          })
        }
    }
    for (const b of f.members ?? [])
      if (['beam', 'column', 'deck'].includes(b.kind))
        obstacles.push({ id: b.id, box: { ...b, z: f.elevation + b.elevation } })
  }
  for (const b of geometry.members) if (b.kind === 'footing') obstacles.push({ id: b.id, box: b })
  for (const { target, mm, line } of specs.values()) {
    const item = report.findings.find((a) => a.id === target)
    function fail(reason: string): never {
      throw Error('@return ' + target + ' at line ' + line + ': ' + reason)
    }
    if (!item) return fail('unknown target')
    const floor = m.floors.find((f) => f.name === item.floor)!
    const row = report.floors
      .find((f) => f.name === floor.name)!
      .walls.find((r) => r.id === item.walls[0])!
    const wall = floor.walls.find((w) => floor.name + '/' + w.id === row.id)!
    const band = row.bands.find((b) => b.insulated)
    if (!band) return fail('missing insulation band')
    const base = floor.elevation + (wall.baseOffset ?? 0)
    function add(r: Rect, z: number, height: number, thickness: number) {
      const p = {
        ...r,
        z,
        height,
        thickness,
        material: band!.material,
        wall: wall.id,
        floor: floor.name,
        target,
      }
      if (![p.width, p.depth, height, thickness].every((n) => Number.isFinite(n) && n > eps))
        fail('empty geometry')
      const conflict = obstacles.find((o) => overlap(o.box, p))
      if (conflict) fail('collision with ' + conflict.id)
      for (const d of decks) {
        if (Math.min(z + height, d.top) - Math.max(z, d.z) <= eps) continue
        const { x, y, width: w, depth: h } = p
        if (
          clip.intersection(d.shape, [
            [
              [x, y],
              [x + w, y],
              [x + w, y + h],
              [x, y + h],
            ],
          ]).length
        )
          fail('collision with ' + d.id)
      }
      pieces.push(p)
      obstacles.push({ id: target, box: p })
    }
    if (item.kind === 'L' && item.candidate) {
      if (mm !== undefined) fail('corner thickness follows the insulation band')
      const other = floor.walls.find((w) => floor.name + '/' + w.id === item.walls[1])!
      const peer = report.floors
        .find((f) => f.name === floor.name)!
        .walls.find((r) => r.id === item.walls[1])!
        .bands.find((b) => b.insulated)
      if (!peer || peer.material !== band.material || peer.mm !== band.mm)
        fail('incompatible bands')
      const bottom = Math.max(base, floor.elevation + (other.baseOffset ?? 0)),
        top = Math.min(base + wall.height, floor.elevation + (other.baseOffset ?? 0) + other.height)
      for (const r of item.candidate) add(r, bottom, top - bottom, band.mm / 1000)
    } else if (item.kind === 'slab' && target === row.id + '/base/slab' && item.throughMm) {
      if (mm !== undefined || floor.elevation === Math.min(...m.floors.map((f) => f.elevation)))
        fail('requires an intermediate slab and inherited thickness')
      const h = item.throughMm / 1000
      add(
        { x: band.x, y: band.y, width: band.width, depth: band.depth },
        base - h,
        h,
        band.mm / 1000,
      )
    } else if (item.opening) {
      const o = wall.openings.find((o) => o.id === item.opening)!
      const frame = renderFrame(wall, o)
      if (mm === undefined || mm / 1000 > frame.width)
        return fail('opening return requires mm within frame width')
      const t = mm / 1000
      if(item.kind==='sill'&&t+(placement(o)?.spec.flashingMm??0)/1000>frame.width)fail('sill return and flashing exceed frame width')
      const side = wall.sides[0]?.split('.').pop(),
        dir = side === 'north' || side === 'east' ? -1 : 1
      const a = wall.alongX ? band.y : band.x,
        b = a + band.mm / 1000
      const set=placement(o)
      const inner = wall.axis + dir*(set?set.stopMm/1000-wall.thickness/2:-frame.depth/2)
      if(set?.drainage&&item.kind==='sill')return fail('Use a drained tray instead of a flat sill return')
      const tray=((set?.spec.flashingMm??0)+(set?.spec.endDamMm??0))/1000
      const lo = dir > 0 ? a : inner,
        hi = dir > 0 ? inner : b
      const start = wall.start + o.offset,
        end = start + o.width
      const key = target.slice(0, target.lastIndexOf('/') + 1)
      const edge = (name: string) => (specs.get(key + name)?.mm ?? 0) / 1000
      const jamb = item.kind.startsWith('jamb'),
        first = item.kind === 'jamb-start'
      const lower = tray + edge('sill') + edge('threshold')
      const z = base + o.sill + (jamb ? lower : item.kind === 'head' ? o.height - t : tray)
      const r = span(
        wall,
        jamb && !first ? end - t : start,
        jamb && first ? start + t : end,
        lo,
        hi,
      )
      add(r, z, jamb ? o.height - lower - edge('head') : t, t)
    } else fail('unsupported interface')
  }
  return pieces
}
export function withReturns(raw: (s: string) => Result) {
  return (s: string): Result => {
    const r = raw(s)
    if (
      !r.success ||
      (!r.model.physicalMm && !r.model.routingMm && !/^\s*\/\/\s*@(?:return|membrane|drainage|catchment|stormwater|masonry|placement|siteWall|skylight|rainfall)\b/m.test(s))
    )
      return r
    try {
      if(r.model.routingMm?.terrain?.pads?.length)grading(r.model.routingMm.terrain)
      attachMembranes(r.model, s)
      attachSiteWalls(r.model,s)
      attachSkylights(r.model,s)
      attachPlacements(r.model,s)
      const pieces=resolveReturns(r.model,s)
      authored.set(r.model, pieces)
      for(const f of r.model.floors)for(const w of f.walls)for(const o of w.openings){
        const set=placement(o)
        if(!set)continue
        for(const shutter of set.shutters){
          for(const piece of pieces){
            if(!piece.target.startsWith(set.spec.target+'/'))continue
            const dir=/[.](north|east)$/.test(w.sides[0]!)?-1:1
            const a=w.alongX?piece.y:piece.x,d=w.alongX?piece.depth:piece.width
            const y=(w.thickness/2+dir*(a-w.axis)+(dir<0?-d:0))*1000
            if(shutter.endMm<=y+1e-6||shutter.startMm>=y+d*1000-1e-6)continue
            const edge=piece.target.split('/').pop()!
            const base=f.elevation+(w.baseOffset??0)+o.sill
            if(piece.z+piece.height<=base+(set.spec.stopGapMm??0)/1000+1e-8)continue
            if(!edge.startsWith('jamb')||(set.spec.guideMm??0)-(shutter.lining?.rail??0)<piece.thickness*1000-1e-6)shutter.issues.push(edge)
          }
          shutter.review=shutter.issues.length>0
        }
      }
      return r
    } catch (e) {
      const message = String(e)
      return {
        success: false,
        diagnostics: [
          {
            line: Number(message.match(/at line (\d+)/)?.[1] ?? 1),
            code: message.includes('grading') ? 'P073' : message.includes('@siteWall') ? 'W060' : message.includes('@skylight') ? 'K058' : message.includes('@placement') ? 'F055' : message.includes('@masonry') ? 'M053' : message.includes('@rainfall')
              ? 'H052'
              : message.includes('@stormwater')
                ? 'S051'
                : message.includes('@catchment')
                  ? 'C050'
                  : message.includes('@drainage')
                    ? 'D049'
                    : message.includes('@membrane')
                      ? 'M048'
                      : 'R044',
            message,
          },
        ],
      }
    }
  }
}

export function toggleReturn(source: string, spec: Spec) {
  const found = readReturns(source).get(spec.target)
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const next = found
    ? source
        .split('\n')
        .filter((_, i) => i !== found.line - 1)
        .join('\n')
    : source + (source.endsWith('\n') ? '' : eol) + '// @return ' + JSON.stringify(spec) + eol
  if (new TextEncoder().encode(next).length > 262144) throw Error('Source exceeds 256 KiB')
  return next
}
