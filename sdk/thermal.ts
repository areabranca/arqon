import {siteWalls} from './site-walls.js'
import {skylights} from './skylights.js'
import {frameJunctions} from './frame-junctions.js'
import {masonry,infill} from './masonry.js'
import {rainfall} from './rainfall.js'
import {stormwater} from './stormwater.js'
import {catchments} from './catchments.js'
import {drainage} from './drainage.js'
import { membraneReport } from './membranes.js'
import { returnSchedule } from './return-data.js'
import type { Model, Wall } from './model.js'
import { assemblySystem } from './physical.js'
import { connections } from './supports.js'
export function insulation(source: string) {
  const ids = new Set<string>()
  for (const line of source.split(/\r?\n/)) {
    if (!/^\s*\/\/\s*@insulation\b/.test(line)) continue
    const id = line.match(/^\s*\/\/\s*@insulation\s+([A-Za-z_]\w*)\s*$/)?.[1]
    if (!id) throw Error('Use // @insulation MaterialID')
    ids.add(id)
  }
  return [...ids]
}
type Rect = { x: number; y: number; width: number; depth: number }
type Band = Rect & { material: string; mm: number; insulated: boolean }
type Status = 'authored' | 'gap' | 'contact' | 'unknown' | 'internal' | 'review'
type Finding = {
  id: string
  floor: string
  x: number
  y: number
  kind:
    | 'L'
    | 'T'
    | 'X'
    | 'slab'
    | 'roof'
    | 'threshold'
    | 'sill'
    | 'jamb-start'
    | 'jamb-end'
    | 'head'
  walls: string[]
  status: Status
  proposal: string
  gapMm?: number
  candidate?: Rect[]
  opening?: string
  widthMm?: number
  heightMm?: number
  sillMm?: number
  frameMm?: number | null
  trim?: string
  trimMm?: number
  trimDepthMm?: number
  edgeMm?: number
  overlapM2?: number
  throughMm?: number
  surfaces?: string[]
}
const mm = (n: number) => Math.round(n * 1e6) / 1000
const snap = (n: number) => Math.round(n * 1e6) / 1e6
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
const xyz = (w: Wall, t: number) => ({ x: w.alongX ? t : w.axis, y: w.alongX ? w.axis : t })
function strip(w: Wall, a: number, b: number): Rect {
  const l = Math.min(a, b),
    d = Math.abs(a - b),
    run = w.solidEnd - w.solidStart
  return w.alongX
    ? { x: w.solidStart, y: l, width: run, depth: d }
    : { x: l, y: w.solidStart, width: d, depth: run }
}
function separation(a: Rect, b: Rect) {
  const x = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width),
    y = Math.max(a.y, b.y) - Math.min(a.y + a.depth, b.y + b.depth)
  return {
    distance: mm(Math.hypot(Math.max(0, x), Math.max(0, y))),
    pointOnly: near(x, 0) && near(y, 0),
  }
}
export function thermal(m: Model, ids: string[] = [], geometry = connections(m)) {
  const materials = new Set(m.materials.map((a) => a.id))
  for (const id of ids) if (!materials.has(id)) throw Error('Unknown @insulation material ' + id)
  const { bearings, skipped } = geometry
  const findings: Finding[] = []
  const assemblies = new Map(m.assemblies.map((a) => [a.id, a]))
  const floors = m.floors.map((f) => {
    const rows = f.walls
      .filter((w) => !skipped.includes(f.name + '/' + w.id))
      .map((w) => {
        const side = w.sides[0]?.split('.').pop(),
          external =
            w.sides.length === 1 && !!side && ['north', 'south', 'east', 'west'].includes(side)
        const mapped=infill(w)
        const system = mapped?'masonry' as const:assemblySystem(m, w)
        const dir = side === 'north' || side === 'east' ? -1 : 1
        let start = w.axis - (dir * w.thickness) / 2
        const bands: Band[] = (assemblies.get(w.assembly ?? '')?.layers ?? []).map((l) => {
          const end = start + dir * l.thickness,
            r = strip(w, start, end)
          start = end
          return {
            ...r,
            material: l.material,
            mm: mm(l.thickness),
            insulated:
              external &&
              (mapped?.report.layers.some(r=>r.material===l.material&&['eps','xps'].includes(r.kind)) || ids.includes(l.material) || (!!system && /^ArqX*FacadeEPS$/.test(l.material))),
          }
        })
        return {
          w,
          id: f.name + '/' + w.id,
          system: system ?? null,
          external,
          bands,
          rect: strip(w, w.axis - w.thickness / 2, w.axis + w.thickness / 2),
        }
      })
    const nodes = new Map<
      string,
      { x: number; y: number; arms: Set<string>; walls: Set<(typeof rows)[number]> }
    >()
    for (const row of rows) {
      const w = row.w
      for (const t of [w.start, w.end, ...w.joints.map((j) => w.start + j.offset)]) {
        const { x, y } = xyz(w, t),
          key = snap(x) + ',' + snap(y)
        if (!nodes.has(key)) nodes.set(key, { x, y, arms: new Set(), walls: new Set() })
        const n = nodes.get(key)!
        n.walls.add(row)
        if (t > w.start + 1e-6) n.arms.add(w.alongX ? 'W' : 'S')
        if (t < w.end - 1e-6) n.arms.add(w.alongX ? 'E' : 'N')
      }
    }
    for (const [key, n] of nodes) {
      const { x, y, arms } = n,
        all = [...n.walls],
        ext = all.filter((r) => r.external)
      if (!(arms.has('N') || arms.has('S')) || !(arms.has('W') || arms.has('E'))) continue
      const kind = arms.size === 4 ? 'X' : arms.size === 3 ? 'T' : 'L'
      const item: Finding = {
        id: f.name + '/' + kind + '/' + key,
        floor: f.name,
        kind,
        x,
        y,
        walls: all.map((r) => r.id),
        status: ext.length ? 'unknown' : 'internal',
        proposal: ext.length
          ? 'Identificar a camada exterior e confirmar a sua ligação.'
          : 'Confirmar a classificação interior das paredes.',
      }
      const a = ext[0],
        b = ext[1],
        u = a?.bands.find((l) => l.insulated),
        v = b?.bands.find((l) => l.insulated)
      if (ext.length === 2 && a && b && u && v) {
        const ranges = [a, b].map(({ w }) =>
          w.solids
            .filter((s) => {
              const t = w.alongX ? x : y
              return t >= s.start - 1e-6 && t <= s.end + 1e-6
            })
            .map((s) => [s.bottom + (w.baseOffset ?? 0), s.top + (w.baseOffset ?? 0)] as const),
        )
        const common = ranges[0]!.some(([l, h]) =>
          ranges[1]!.some(([p, q]) => Math.min(h, q) > Math.max(l, p) + 1e-6),
        )
        if (common) {
          const { distance, pointOnly } = separation(u, v)
          item.gapMm = distance
          // Preview a square return only where both runs terminate short of the opposite strip.
          if (kind === 'L' && distance > 0 && a.w.alongX !== b.w.alongX) {
            const h = a.w.alongX ? u : v,
              vert = a.w.alongX ? v : u
            const left = h.x + h.width <= vert.x + 1e-6,
              right = vert.x + vert.width <= h.x + 1e-6
            const below = vert.y + vert.depth <= h.y + 1e-6,
              above = h.y + h.depth <= vert.y + 1e-6
            if ((left || right) && (below || above)) {
              const x0 = left ? h.x + h.width : vert.x,
                x1 = left ? vert.x + vert.width : h.x
              const y0 = below ? vert.y + vert.depth : h.y + h.depth,
                y1 = below ? h.y : vert.y
              item.candidate = [
                { x: x0, y: h.y, width: x1 - x0, depth: h.depth },
                { x: vert.x, y: y0, width: vert.width, depth: y1 - y0 },
              ].filter((p) => p.width > 1e-6 && p.depth > 1e-6)
            }
          }
          item.status = distance > 0 ? 'gap' : pointOnly ? 'review' : 'contact'
          item.proposal =
            distance > 0
              ? 'Estudar o prolongamento e a sobreposição das faixas de isolamento no encontro.'
              : pointOnly
                ? 'Contacto pontual. Rever a largura do retorno.'
                : 'Confirmar a ligação ao longo da altura e os remates do encontro.'
        }
      }
      findings.push(item)
    }
    const lookup = new Map(rows.map((r) => [r.id, r]))
    for (const b of bearings) {
      const row = lookup.get(b.id)
      if (!row?.external) continue
      const { w, bands } = row,
        layer = bands.findIndex((l) => l.insulated)
      const plates = b.supports.filter((s) => s.kind === 'slab' || s.kind === 'roof')
      for (const kind of ['slab', 'roof'] as const) {
        const surfaces = plates.filter((s) => s.kind === kind)
        if (!surfaces.length) continue
        const band = b.layers[layer]
        findings.push({
          id: b.id + '/' + b.face + '/' + kind,
          floor: f.name,
          ...xyz(w, (w.start + w.end) / 2),
          walls: [b.id],
          kind,
          status: band ? 'review' : 'unknown',
          throughMm: mm(Math.max(...surfaces.map((s) => s.height))),
          ...(band ? { overlapM2: band.sameMaterialArea } : {}),
          surfaces: surfaces.map((s) => s.id),
          proposal:
            kind === 'roof'
              ? 'Verificar o retorno da fachada na platibanda e a ligação ao isolamento da cobertura.'
              : 'Verificar a continuidade pela testa da laje e o remate do isolamento exterior.',
        })
      }
    }
    for (const { id, w, external, bands } of rows) {
      if (!external) continue
      for (const o of w.openings) {
        const sill = f.sills?.find((s) => s.wall === w.id && s.host === o.id)
        for (const kind of [
          'jamb-start',
          'jamb-end',
          'head',
          o.kind === 'door' || o.sill === 0 ? 'threshold' : 'sill',
        ] as const) {
          const jamb = kind.startsWith('jamb'),
            bottom = kind === 'threshold' || kind === 'sill'
          const pos =
            w.start +
            o.offset +
            (kind === 'jamb-start' ? 0 : kind === 'jamb-end' ? o.width : o.width / 2)
          findings.push({
            id: id + '/' + o.id + '/' + kind,
            kind,
            floor: f.name,
            walls: [id],
            ...xyz(w, pos),
            opening: o.id,
            widthMm: mm(o.width),
            heightMm: mm(o.height),
            sillMm: mm(o.sill),
            frameMm: o.frame ? mm(o.frame) : null,
            edgeMm: mm(jamb ? o.height : o.width),
            status: bands.some((l) => l.insulated) ? 'review' : 'unknown',
            ...(bottom && sill
              ? { trim: sill.id, trimMm: mm(sill.thickness), trimDepthMm: mm(sill.depth) }
              : {}),
            proposal: jamb
              ? 'Conferir o retorno do isolamento até ao aro e as folgas da ombreira.'
              : kind === 'head'
                ? 'Rever a continuidade sob a padieira e junto ao aro superior.'
                : kind === 'threshold'
                  ? 'Verificar a separação térmica na soleira e a transição de pavimentos.'
                  : 'Conferir o isolamento sob o peitoril e a ligação ao caixilho.',
          })
        }
      }
    }
    return { name: f.name, walls: rows.map(({ w, ...r }) => ({ ...r, alongX: w.alongX })) }
  })
  const returns = returnSchedule(m)
  const applied = new Set(returns.pieces.map((p) => p.target))
  for (const item of findings)
    if (applied.has(item.id)) {
      item.status = 'authored'
      item.proposal = 'Retorno modelado. Confirmar em obra a ligação entre materiais.'
    }
  return {
    returns,
    membranes: membraneReport(m),
    frameJunctions:frameJunctions(m,findings),
    masonry:masonry(m),
    rainfall:rainfall(m),
    siteWalls:siteWalls(m),
    stormwater:stormwater(m),
    skylights:skylights(m),
    catchments:catchments(m),
    drainage: drainage(m),
    building: m.building,
    scope: 'Geometric screening only. No heat-flow calculation.',
    floors,
    findings,
    skipped,
  }
}
