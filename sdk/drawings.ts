import { exportDXF, type Drawing, type XY } from './cad.js'
import { formMesh, hostedParts } from './forms.js'
import { slabs } from './details.js'
import type { Model } from './model.js'

const sizes = {
  A0: [1189, 841],
  A1: [841, 594],
  A2: [594, 420],
  A3: [420, 297],
  A4: [297, 210],
} as const
const titles = {
  plan: 'Planta',
  x: 'Corte X',
  y: 'Corte Y',
  north: 'Alçado Norte',
  south: 'Alçado Sul',
  east: 'Alçado Este',
  west: 'Alçado Oeste',
}
export interface SheetOptions {
  view: keyof typeof titles
  floor: string
  /** Local height for plans, absolute model X or Y for sections, in metres. */
  cut: number
  scale: 50 | 100 | 200
  paper: keyof typeof sizes
  portrait?: boolean
  project?: string
  author?: string
  number?: string
  revision?: string
}
type Path = { points: XY[]; layer: string; fill: string; weight: number; depth: number }
type Label = { at: XY; text: string; size: number; angle: number }
const white = '#ffffff',
  ink = '#19383c',
  cutInk = '#314e52',
  accent = '#087668'
const fmt = (n: number) => String(+n.toFixed(5))
const box = (x: number, y: number, u: number, v: number): XY[] => [
  [x, y],
  [u, y],
  [u, v],
  [x, v],
]
const clean = (s: string) =>
  s
    .normalize('NFC')
    .replace(/[^ -~\u00a0-\u00ff]/g, '?')
    .trim()
const xml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function span(p: XY[], axis: 0 | 1) {
  let lo = Infinity,
    hi = -Infinity
  for (const q of p) {
    lo = Math.min(lo, q[axis])
    hi = Math.max(hi, q[axis])
  }
  return [lo, hi] as const
}
function intersections(ring: XY[], axis: 0 | 1, cut: number) {
  const result: number[] = [],
    other = axis === 0 ? 1 : 0
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    if (a[axis] < cut === b[axis] < cut) return
    result.push(a[other] + ((b[other] - a[other]) * (cut - a[axis])) / (b[axis] - a[axis]))
  })
  return result
}
/** Project compiled floor geometry. Primitives use model metres until sheet layout. */
export function architecturalSheet(model: Model, o: SheetOptions): {
  width: 210 | 297 | 1189 | 841 | 594 | 420
  height: 210 | 297 | 1189 | 841 | 594 | 420
  warnings: string[]
  svg: string
  pdf: () => Uint8Array<ArrayBuffer>
  dxf: () => string
} {
  const f = model.floors.find((a) => a.name === o.floor)
  if (
    !f ||
    !Object.hasOwn(sizes, o.paper) ||
    !Object.hasOwn(titles, o.view) ||
    ![50, 100, 200].includes(o.scale) ||
    !Number.isFinite(o.cut)
  )
    throw Error('Invalid sheet settings')
  const plan = o.view === 'plan',
    section = o.view === 'x' || o.view === 'y',
    elevation = !plan && !section
  const axis = o.view === 'x' || o.view === 'east' || o.view === 'west' ? 0 : 1,
    other = axis === 0 ? 1 : 0
  const sign = o.view === 'north' || o.view === 'west' ? -1 : 1,
    near = o.view === 'north' || o.view === 'east' ? 1 : -1
  if (plan && (o.cut < 0 || o.cut > f.height)) throw Error('Cut outside floor / Corte fora do piso')
  const paths: Path[] = [],
    labels: Label[] = [],
    warnings = new Set<string>()
  const k = 1000 / o.scale
  function draw(points: XY[], layer: string, fill = '', weight = 0.18, depth = 0) {
    if (paths.length >= 24000) throw Error('Drawing exceeds 24000 paths')
    if (points.some((p) => !p.every(Number.isFinite))) throw Error('Invalid geometry')
    paths.push({ points, layer, fill, weight, depth })
  }
  function label(at: XY, text: string, size = 2.6, angle = 0) {
    labels.push({ at, text: clean(text), size, angle })
  }
  const openings: number[] = [],
    verticalOpenings: number[] = []
  const faces: V[][] = []
  for (const floor of plan ? [f] : model.floors) {
    const z = floor.elevation
    function prism(ring: XY[], bottom: number, top: number, layer: string, voids: XY[][] = []) {
      if (top <= bottom || !ring.length) return
      if (plan) {
        if (bottom <= o.cut && o.cut < top) draw(ring, layer, cutInk, 0.28)
      } else if (section) {
        const hits = [ring, ...voids]
          .flatMap((r) => intersections(r, axis, o.cut))
          .sort((a, b) => a - b)
        for (let i = 1; i < hits.length; i += 2)
          if (hits[i]! > hits[i - 1]! + 1e-8)
            draw(box(hits[i - 1]!, z + bottom, hits[i]!, z + top), layer, cutInk, 0.28)
      } else {
        const [l, r] = span(ring, other),
          [a, b] = span(ring, axis)
        draw(
          box(l * sign, z + bottom, r * sign, z + top),
          layer,
          layer === 'A-SLAB' ? '#dce4e4' : white,
          0.23,
          near > 0 ? b : -a,
        )
      }
    }
    if (plan)
      for (const r of floor.rooms) {
        draw(r.boundary, 'A-ROOM', '#f1f6f5', 0.12)
        label([r.centroid[0], r.centroid[1] + 2 / k], r.name, 2.9)
        label([r.centroid[0], r.centroid[1] - 2 / k], r.area.toFixed(2) + ' m²', 2.4)
      }
    for (const s of slabs(floor)) {
      if (plan) {
        for (const r of [s.geometry.boundary, ...s.geometry.voids]) draw([...r, r[0]!], 'A-SLAB')
      } else prism(s.geometry.boundary, -s.thickness, 0, 'A-SLAB', s.geometry.voids)
    }
    if (!floor.construction && floor.slab > 0 && !plan) {
      for (const r of floor.rooms) prism(r.boundary, -floor.slab, 0, 'A-SLAB')
      warnings.add('Lajes automáticas aproximadas pelos compartimentos.')
    }
    for (const w of floor.walls) {
      const [x, y] = w.from,
        dx = w.to[0] - x,
        dy = w.to[1] - y,
        len = Math.hypot(dx, dy),
        h = w.thickness / 2,
        base = w.baseOffset ?? 0
      const pt = (s: number, t: number): XY => [
        x + (s * dx - t * dy) / len,
        y + (s * dy + t * dx) / len,
      ]
      const band = (a: number, b: number) => [pt(a, -h), pt(b, -h), pt(b, h), pt(a, h)]
      if (elevation) {
        prism(band(w.solidStart - w.start, w.solidEnd - w.start), base, base + w.height, 'A-WALL')
        if (Math.abs(w.to[axis] - w.from[axis]) > 1e-6) continue
      } else
        for (const s of w.solids)
          prism(band(s.start - w.start, s.end - w.start), base + s.bottom, base + s.top, 'A-WALL')
      for (const hole of w.openings) {
        const a = hole.offset,
          b = a + hole.width,
          low = base + hole.sill,
          high = low + hole.height
        const layer = hole.kind === 'door' ? 'A-DOOR' : 'A-WINDOW'
        if (plan && low <= o.cut && o.cut < high) {
          if (hole.kind === 'window')
            for (const t of [-h / 3, h / 3]) draw([pt(a, t), pt(b, t)], layer)
          else if (hole.swing) {
            const left = hole.swing === 'left',
              pivot = left ? a : b,
              d = left ? 1 : -1
            draw([pt(pivot, 0), pt(pivot, hole.width)], layer)
            draw(
              Array.from({ length: 17 }, (_, j) =>
                pt(
                  pivot + d * hole.width * Math.cos((j * Math.PI) / 32),
                  hole.width * Math.sin((j * Math.PI) / 32),
                ),
              ),
              layer,
              '',
              0.12,
            )
          } else draw([pt(a, 0), pt(b, 0)], layer, '', 0.1)
          if (Math.abs(dy) < 1e-6) openings.push(pt(a, 0)[0], pt(b, 0)[0])
          if (Math.abs(dx) < 1e-6) verticalOpenings.push(pt(a, 0)[1], pt(b, 0)[1])
        } else if (elevation) {
          const l = pt(a, 0)[other] * sign,
            r = pt(b, 0)[other] * sign,
            depth = w.from[axis] * near + h + 1e-6
          draw(
            box(l, z + low, r, z + high),
            layer,
            hole.kind === 'window' ? '#dceeee' : '#f1ede4',
            0.25,
            depth,
          )
          if (hole.kind === 'window')
            draw(
              [
                [(l + r) / 2, z + low],
                [(l + r) / 2, z + high],
              ],
              layer,
              '',
              0.15,
              depth,
            )
        }
      }
    }
    for (const form of floor.forms ?? []) {
      const meshes = [
        formMesh(form),
        ...hostedParts(form).flatMap((p) => [...p.frame, p.panel, ...(p.lintel ? [p.lintel] : [])]),
      ]
      if (elevation) warnings.add('Formas complexas em projeção de arestas.')
      for (const mesh of meshes)
        for (const face of mesh.faces) {
          const tri = face.map((i) => mesh.vertices[i]!)
          if (elevation) {
            if (faces.length >= 20000) throw Error('Too many faces / Demasiadas faces')
            faces.push(tri.map((a): V => [sign * a[other], a[2] + z, near * a[axis]]))
          } else {
            const hits: XY[] = [],
              i = plan ? 2 : axis
            tri.forEach((a, j) => {
              const b = tri[(j + 1) % 3]!
              if (a[i] < o.cut === b[i] < o.cut) return
              const value = (n: 0 | 1 | 2) =>
                a[n] + ((b[n] - a[n]) * (o.cut - a[i])) / (b[i] - a[i])
              hits.push(plan ? [value(0), value(1)] : [value(other), value(2) + z])
            })
            if (
              hits.length === 2 &&
              Math.hypot(hits[0]![0] - hits[1]![0], hits[0]![1] - hits[1]![1]) > 1e-8
            )
              draw(hits, 'A-FORM', '', 0.35)
          }
        }
    }
  }
  if (faces.length) visibleEdges(faces, (points, d) => draw(points, 'A-FORM', '', 0.21, d))
  if (!paths.length) throw Error('Empty view / Vista vazia')
  paths.sort((a, b) => a.depth - b.depth)
  const points = paths.flatMap((p) => p.points),
    [x, u] = span(points, 0),
    [y, v] = span(points, 1)
  const [pw, ph] = sizes[o.paper],
    width = o.portrait ? ph : pw,
    height = o.portrait ? pw : ph
  if ((u - x) * k > width - 58 || (v - y) * k > height - 82)
    throw Error('Choose a larger sheet or smaller scale / Aumente a folha ou reduza a escala')
  const line = (a: XY, b: XY) => draw([a, b], 'A-DIM', '', 0.14)
  function dimension(a: number, b: number, offset: number, vertical = false) {
    const p = (s: number, d: number): XY => (vertical ? [x - d / k, s] : [s, y - d / k])
    line(p(a, offset), p(b, offset))
    for (const s of [a, b]) {
      line(p(s, offset - 2), p(s, offset + 2))
      line(p(s - 1 / k, offset + 1), p(s + 1 / k, offset - 1))
    }
    label(p((a + b) / 2, offset + 2.7), fmt(Math.round((b - a) * 1000)), 2.5, vertical ? 90 : 0)
  }
  dimension(x, u, 14)
  dimension(y, v, 14, true)
  const verticalStops = [y, ...new Set(verticalOpenings), v].sort((a, b) => a - b)
  if (verticalOpenings.length)
    for (let i = 1; i < verticalStops.length; i++)
      if ((verticalStops[i]! - verticalStops[i - 1]!) * k >= 9)
        dimension(verticalStops[i - 1]!, verticalStops[i]!, 6, true)
  if (!plan)
    for (const level of model.floors) {
      const l = level.elevation
      if (l < y || l > v) continue
      line([u + 1 / k, l], [u + 18 / k, l])
      label([u + 9 / k, l + 2 / k], (l >= 0 ? '+' : '') + l.toFixed(3) + ' m', 2.4)
    }
  const stops = [x, ...new Set(openings), u].sort((a, b) => a - b)
  if (openings.length)
    for (let i = 1; i < stops.length; i++)
      if ((stops[i]! - stops[i - 1]!) * k >= 9) dimension(stops[i - 1]!, stops[i]!, 6)
  for (const a of [x, u]) line([a, y - 1 / k], [a, y - 16 / k])
  for (const b of [y, v]) line([x - 1 / k, b], [x - 16 / k, b])
  const tx = width / 2 + 4 - ((x + u) * k) / 2,
    ty = height / 2 + 16 - ((y + v) * k) / 2
  const paper = (p: XY): XY => [tx + p[0] * k, ty + p[1] * k]
  const art = paths.map((p) => ({ ...p, points: p.points.map(paper) }))
  const texts = labels.map((l) => ({ ...l, at: paper(l.at) }))
  function frame(p: XY[], weight = 0.2) {
    art.push({ points: p, weight, layer: 'FRAME', depth: 0, fill: '' })
  }
  function note(a: number, b: number, text: string, size: number, max: number) {
    const s = clean(text)
    if (s.length * size * 0.62 > max) warnings.add('Texto longo na legenda.')
    texts.push({ at: [a, b], text: s, size, angle: 0 })
  }
  frame([...box(8, 8, width - 8, height - 8), [8, 8]], 0.35)
  frame(
    [
      [8, 32],
      [width - 8, 32],
    ],
    0.35,
  )
  frame([
    [width - 68, 8],
    [width - 68, 32],
  ])
  frame([
    [width - 38, 8],
    [width - 38, 32],
  ])
  const cx = (width - 60) / 2
  note(cx, 25, o.project || model.building, 3.8, width - 80)
  note(
    cx,
    17,
    titles[o.view] +
      '  /  ' +
      (plan ? f.name + '  +' + fmt(o.cut) + ' m' : section ? fmt(o.cut) + ' m' : 'ARQ') +
      '  /  ' +
      (o.author || 'Arqon'),
    2.7,
    width - 80,
  )
  note(width - 53, 24, '1:' + o.scale, 3.6, 27)
  note(width - 53, 15, o.paper + ' / mm', 2.5, 27)
  note(width - 23, 24, o.number || 'AR-01', 3.3, 27)
  note(width - 23, 15, 'REV ' + (o.revision || '00'), 2.4, 27)
  frame(
    [
      [14, height - 17],
      [14 + k, height - 17],
    ],
    0.45,
  )
  for (const a of [14, 14 + k])
    frame([
      [a, height - 18],
      [a, height - 16],
    ])
  note(22 + k, height - 17, '1 m', 2.5, 12)
  note(width - 27, height - 17, 'ARQON   /   ARQ', 2.6, 35)
  return {
    width,
    height,
    warnings: [...warnings],
    svg: svg(width, height, art, texts),
    pdf: () => pdf(width, height, art, texts),
    dxf: () => {
      const d: Drawing = {
        unit: 'mm',
        origin: [0, 0],
        omitted: {},
        entities: paths.map((p) => ({
          kind: 'LWPOLYLINE',
          layer: p.layer,
          closed: !!p.fill,
          points: p.points,
        })),
        labels: labels.map((l) => ({
          at: l.at,
          text: l.text,
          height: l.size / k,
          rotation: l.angle,
        })),
      }
      return exportDXF(d)
    },
  }
}
function svg(w: number, h: number, paths: Path[], labels: Label[]) {
  const lines = paths
    .map(
      (p) =>
        `<path d="M${p.points.map(([x, y]) => fmt(x) + ' ' + fmt(h - y)).join('L')}${p.fill ? 'Z' : ''}" stroke-width="${p.weight}" fill="${p.fill || 'none'}"/>`,
    )
    .join('')
  const text = labels
    .map(
      ({ at: [x, y], size, text, angle }) =>
        `<text transform="translate(${fmt(x)} ${fmt(h - y)}) rotate(${-angle})" font-size="${size}" y="${size * 0.34}">${xml(text)}</text>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="white"/><g stroke="${ink}" stroke-linejoin="round">${lines}</g><g fill="${accent}" font-family="Helvetica,Arial,sans-serif" text-anchor="middle">${text}</g></svg>`
}
// ASCII PDF operators, WinAnsi labels encoded in hex. Every stream length and offset is byte-exact.
function pdf(w: number, h: number, paths: Path[], labels: Label[]) {
  const unit = 72 / 25.4
  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => fmt(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ')
  let data = fmt(unit) + ' 0 0 ' + fmt(unit) + ' 0 0 cm\n1 j ' + rgb(ink) + ' RG\n'
  for (const p of paths) {
    data +=
      fmt(p.weight) +
      ' w ' +
      p.points.map(([x, y], i) => fmt(x) + ' ' + fmt(y) + (i ? ' l' : ' m')).join(' ') +
      (p.fill ? ' h ' + rgb(p.fill) + ' rg B' : ' S') +
      '\n'
  }
  data += rgb(accent) + ' rg\n'
  for (const {
    at: [x, y],
    size,
    text,
    angle,
  } of labels) {
    const bytes = Array.from(text, (ch) => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('')
    const advance = Array.from(text, (ch) =>
      /[ ilI.,:]/.test(ch) ? 0.26 : /[MWm]/.test(ch) ? 0.85 : /[A-Z]/.test(ch) ? 0.67 : 0.55,
    ).reduce((a, b) => a + b, 0)
    data +=
      'BT /F ' +
      size +
      ' Tf ' +
      (angle ? '0 1 -1 0' : '1 0 0 1') +
      ' ' +
      fmt(x) +
      ' ' +
      fmt(y) +
      ' Tm ' +
      fmt((-advance * size) / 2) +
      ' ' +
      fmt(-size * 0.34) +
      ' Td <' +
      bytes +
      '> Tj ET\n'
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
      fmt(w * unit) +
      ' ' +
      fmt(h * unit) +
      '] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Length ' + data.length + ' >>\nstream\n' + data + 'endstream',
  ]
  let out = '%PDF-1.4\n',
    xref = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((s, i) => {
    xref += String(out.length).padStart(10, '0') + ' 00000 n \n'
    out += i + 1 + ' 0 obj\n' + s + '\nendobj\n'
  })
  return new TextEncoder().encode(
    out + xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + out.length + '\n%%EOF\n',
  )
}
// Orthographic depth is affine on every non-edge-on triangle. Clip each crease
// to the intervals where no projected triangle is closer to the observer.
type V = [number, number, number]
function visibleEdges(faces: V[][], emit: (p: XY[], depth: number) => void) {
  const edges = new Map<string, { a: V; b: V; plane: string; crease: boolean }>()
  const triangles = []
  const cross = (a: V, b: V, p: V) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  for (const tri of faces) {
    const a = tri[0]!,
      b = tri[1]!,
      c = tri[2]!,
      det = cross(a, b, c)
    if (Math.abs(det) < 1e-10) continue
    const dx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / det
    const dy = ((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / det
    const plane = [dx, dy, a[2] - dx * a[0] - dy * a[1]].map(fmt).join(',')
    triangles.push({
      tri,
      dir: Math.sign(det),
      dx,
      dy,
      minX: Math.min(a[0], b[0], c[0]),
      maxX: Math.max(a[0], b[0], c[0]),
      minY: Math.min(a[1], b[1], c[1]),
      maxY: Math.max(a[1], b[1], c[1]),
    })
    tri.forEach((start, i) => {
      const end = tri[(i + 1) % 3]!,
        key = [start.map(fmt).join(','), end.map(fmt).join(',')].sort().join('/')
      const prev = edges.get(key)
      if (!prev) edges.set(key, { a: start, b: end, plane, crease: true })
      else if (prev.plane === plane) prev.crease = false
    })
  }
  if (edges.size * triangles.length > 30000000)
    throw Error('Elevation too complex / Alçado demasiado complexo')
  for (const { a, b, crease } of edges.values()) {
    if (!crease) continue
    const minX = Math.min(a[0], b[0]),
      maxX = Math.max(a[0], b[0]),
      minY = Math.min(a[1], b[1]),
      maxY = Math.max(a[1], b[1])
    let spans = [[0, 1] as XY]
    for (const t of triangles) {
      if (!spans.length) break
      if (t.maxX < minX || t.minX > maxX || t.maxY < minY || t.minY > maxY) continue
      let lo = 0,
        hi = 1
      function clip(u: number, v: number) {
        if (u < 0 && v < 0) hi = -1
        else if (u < 0) lo = Math.max(lo, u / (u - v))
        else if (v < 0) hi = Math.min(hi, u / (u - v))
      }
      const origin = t.tri[0]!
      const front = (p: V) =>
        origin[2] + t.dx * (p[0] - origin[0]) + t.dy * (p[1] - origin[1]) - p[2] - 1e-6
      clip(front(a), front(b))
      for (let i = 0; i < 3 && hi > lo; i++) {
        const u = t.tri[i]!,
          v = t.tri[(i + 1) % 3]!
        clip(t.dir * cross(u, v, a) + 1e-10, t.dir * cross(u, v, b) + 1e-10)
      }
      if (hi <= lo) continue
      const next: XY[] = []
      for (const [x, y] of spans) {
        if (x < lo) next.push([x, Math.min(y, lo)])
        if (y > hi) next.push([Math.max(hi, x), y])
      }
      spans = next
    }
    const pt = (s: number): XY => [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])]
    for (const [l, r] of spans)
      if ((r - l) * Math.hypot(maxX - minX, maxY - minY) > 1e-5)
        emit([pt(l), pt(r)], Math.max(a[2], b[2]))
  }
}
