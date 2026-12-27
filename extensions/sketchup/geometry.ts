import type { Model, Wall } from '../../sdk/model'
import { formMesh, hostedParts, roofDrainage } from '../../sdk/forms'
import { openingDetail, slabs } from '../../sdk/details'

type XY = [number, number]
type Mesh = ReturnType<typeof formMesh>
type Part = Mesh & { material: string }
type Meta = Record<string, string | number | null | undefined>
type Item = { key: string; kind: string; tag: string; meta: Meta; parts: Part[]; outline?: XY[] }

const rect = (x: number, y: number, w: number, d: number): XY[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
]
function ring(points: XY[]) {
  const area = points.reduce((a, [x, y], i) => {
    const [u, v] = points[(i + 1) % points.length]!
    return a + x * v - y * u
  }, 0)
  return area < 0 ? [...points].reverse() : points
}
function part(mesh: Mesh, material?: string | null): Part {
  return { ...mesh, material: material || '@Default' }
}
function plate(
  boundary: XY[],
  at: number,
  depth: number,
  material?: string | null,
  holes: XY[][] = [],
) {
  return part(
    formMesh({
      boundary: ring(boundary),
      at,
      depth,
      shift: [0, 0],
      plane: 'xy',
      cuts: holes.map((h) => ({ boundary: ring(h), depth })),
      role: 'slab',
      id: '',
      volume: 0,
    }),
    material,
  )
}
function section(
  w: Wall,
  a: number,
  b: number,
  y: number,
  t: number,
  low: number,
  high: number,
  mat?: string | null,
  mitre = false,
) {
  const [x0, y0] = w.from,
    angle = Math.atan2(w.to[1] - y0, w.to[0] - x0)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const outline = rect(a, y, b - a, t).map(([x, v]): XY => {
    const k = mitre
      ? x === a && a === w.solidStart
        ? w.mitre?.[0]
        : x !== a && b === w.solidEnd
          ? w.mitre?.[1]
          : 0
      : 0
    const u = x - w.start + v * (k ?? 0)
    return [x0 + c * u - s * v, y0 + s * u + c * v]
  })
  return plate(outline, (w.baseOffset ?? 0) + low, high - low, mat)
}
export function geometry(model: Model) {
  const colors: Record<string, string> = {
    '@Default': '#ebe6dc',
    '@Slab': '#c8c8be',
    '@Frame': '#40545b',
    '@Glass': '#9ed0da',
    '@Door': '#b38b68',
    '@Structure': '#abaeb1',
    '@Roof': '#b7674c',
  }
  for (const m of model.materials) colors[m.id] = m.color
  const warnings: string[] = []
  const floors = model.floors.map((f) => {
    const items: Item[] = []
    function add(
      id: string,
      kind: string,
      parts: Part[],
      meta: Meta = {},
      tag = 'Architecture',
      outline?: XY[],
    ) {
      items.push({
        key: f.name + '.' + id,
        kind,
        parts,
        meta,
        tag,
        ...(outline ? { outline } : {}),
      })
    }
    for (const p of slabs(f))
      add(
        p.id,
        'slab',
        [plate(p.geometry.boundary, -p.thickness, p.thickness, '@Slab', p.geometry.voids)],
        { thickness: p.thickness, area: p.geometry.netArea },
        'Slabs',
      )
    for (const r of f.rooms) {
      add(r.name, r.kind, [], { area: r.area, finish: r.finish }, 'Spaces', r.boundary)
      if (!f.construction && f.slab > 0) {
        const s = f.stair,
          holes = s && s.room === r.name ? [rect(s.x, s.y, s.width, s.depth)] : []
        add(
          r.name + '.slab',
          'slab',
          [
            plate(
              r.boundary,
              -f.slab - (r.kind === 'pool' ? 0.06 : 0),
              f.slab,
              r.finish || '@Slab',
              holes,
            ),
          ],
          { thickness: f.slab, finish: r.finish },
          'Slabs',
        )
      }
      if (f.roofThickness && r.kind === 'room')
        add(
          r.name + '.roof',
          'roof',
          [plate(r.boundary, f.height, f.roofThickness, '@Roof')],
          { thickness: f.roofThickness },
          'Roofs',
        )
    }
    for (const w of f.walls) {
      const parts: Part[] = []
      const layers = model.assemblies.find((a) => a.id === w.assembly)?.layers ?? [
        { material: '@Default', thickness: w.thickness },
      ]
      for (const p of w.solids) {
        let y = -w.thickness / 2
        for (const l of layers) {
          parts.push(section(w, p.start, p.end, y, l.thickness, p.bottom, p.top, l.material, true))
          y += l.thickness
        }
      }
      if (parts.length)
        add(w.id, 'wall', parts, {
          height: w.height,
          thickness: w.thickness,
          assembly: w.assembly,
          netArea: w.netArea,
          ifcId: w.ifcId,
        })
      else warnings.push(f.name + '.' + w.id + ' has no wall solids.')
      for (const o of w.openings) {
        const a = w.start + o.offset,
          b = a + o.width,
          lo = o.sill,
          hi = lo + o.height
        const { frame: r } = openingDetail(o),
          depth = w.thickness * 0.85,
          win = o.kind === 'window'
        const piece = (x: number, u: number, z: number, v: number, t = depth, m = '@Frame') =>
          section(w, x, u, -t / 2, t, z, v, m)
        const pieces = [
          piece(a, a + r, lo, hi),
          piece(b - r, b, lo, hi),
          piece(a + r, b - r, hi - r, hi),
        ]
        if (win) pieces.push(piece(a + r, b - r, lo, lo + r))
        const mid = (a + b) / 2
        if (win && o.family !== 'single')
          pieces.push(piece(mid - r / 2, mid + r / 2, lo + r, hi - r))
        const spans =
          win && o.family !== 'single'
            ? ([
                [a + r, mid - r / 2],
                [mid + r / 2, b - r],
              ] as XY[])
            : ([[a + r, b - r]] as XY[])
        for (const [x, u] of spans)
          pieces.push(
            piece(
              x,
              u,
              lo + (win ? r : 0),
              hi - r,
              Math.min(depth, win ? 0.012 : 0.045),
              win ? '@Glass' : '@Door',
            ),
          )
        add(
          o.id,
          o.kind,
          pieces,
          {
            host: f.name + '.' + w.id,
            width: o.width,
            height: o.height,
            sill: o.sill,
            offset: o.offset,
            family: o.family,
            swing: o.swing,
            ifcId: o.ifcId,
          },
          'Openings',
        )
      }
    }
    for (const g of f.forms ?? []) {
      const parts = g.detailing
        ? g.detailing.layers.map((l, i) => part(formMesh(g, i), l.material))
        : [part(formMesh(g), g.role === 'roof' ? '@Roof' : '@Default')]
      add(
        g.id,
        g.role,
        parts,
        { assembly: g.detailing?.assembly, volume: g.volume, ifcId: g.ifcId },
        g.role === 'roof' ? 'Roofs' : 'Architecture',
      )
      for (const { opening: o, fill, frame, panel, lintel } of hostedParts(g)) {
        const id = g.id + '.' + o.id
        add(
          id,
          fill.kind,
          [
            ...frame.map((m) => part(m, '@Frame')),
            part(panel, fill.kind === 'window' ? '@Glass' : '@Door'),
          ],
          {
            host: f.name + '.' + g.id,
            width: fill.width,
            height: o.head - o.sill,
            sill: o.sill,
            swing: fill.swing,
          },
          'Openings',
        )
        if (lintel)
          add(
            id + '.lintel',
            'lintel',
            [part(lintel, '@Structure')],
            { host: f.name + '.' + id },
            'Structure',
          )
      }
      for (const [i, p] of roofDrainage(g).entries())
        add(
          g.id + '.' + p.kind + i,
          p.kind,
          [part(p.mesh, '@Frame')],
          { length: p.length },
          'Roofs',
        )
    }
    for (const m of f.members ?? []) {
      if (!['column', 'beam', 'deck'].includes(m.kind)) {
        warnings.push(f.name + '.' + m.id + ' · ' + m.kind + ' omitted')
        continue
      }
      add(
        m.id,
        m.kind,
        [
          plate(
            rect(m.x, m.y, m.width, m.depth),
            m.elevation,
            m.height,
            m.materialId || '@Structure',
          ),
        ],
        { width: m.width, height: m.height, depth: m.depth, material: m.materialId },
        'Structure',
      )
    }
    for (const c of f.ceilings ?? [])
      add(
        c.id,
        'ceiling',
        [plate(c.boundary, c.height, c.thickness, c.materialId)],
        { thickness: c.thickness },
        'Ceilings',
      )
    if (f.stair) {
      const s = f.stair,
        r = s.rise / s.steps,
        d = s.depth / s.steps
      add(
        s.id,
        'stair',
        Array.from({ length: s.steps }, (_, i) =>
          plate(rect(s.x, s.y + i * d, s.width, d), -s.rise + i * r, r),
        ),
        { steps: s.steps, rise: s.rise },
      )
    }
    for (const list of [f.tiling, f.slats, f.shutters, f.sills, f.underfloor])
      for (const v of list ?? []) warnings.push(f.name + '.' + v.id + ' · interior detail omitted')
    if (items.every((i) => i.outline)) for (const item of items) item.tag = 'Footprints'
    return { name: f.name, elevation: f.elevation, items }
  })
  if (model.installations?.length) warnings.push('Installation schedules and networks omitted.')
  return { building: model.building, colors, floors, warnings }
}
