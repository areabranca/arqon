import { returnSchedule } from './return-data.js'
import type { Model } from './model.js'
import { globalId } from './ifc-id.js'

export function returnRows(model: Model) {
  const seen = new Map<string, number>()
  return returnSchedule(model).pieces.map((p) => {
    const n = (seen.get(p.target) ?? 0) + 1
    seen.set(p.target, n)
    const id = 'Return/' + p.target + '/' + n
    const volume = p.width * p.height * p.depth
    return { ...p, id, volume, area: volume / p.thickness }
  })
}
type Row = ReturnType<typeof returnRows>[number]
export async function exchangeRows(model: Model) {
  return Promise.all(
    returnRows(model).map(async (p) => {
      const guid = await globalId(JSON.stringify(['arqon', model.building, 'COVERING', p.id]))
      return {
        ...p,
        guid,
        layer: 'ARQ_' + Array.from(guid, (c) => c.charCodeAt(0).toString(16)).join(''),
      }
    }),
  )
}
type Part = Awaited<ReturnType<typeof exchangeRows>>[number]
const mm = (v: number) => Number((1000 * v).toFixed(6))
export function sectionOf(p: Row) {
  const vertical = /\/(slab|head|sill|threshold)$/.test(p.target)
  const axis = vertical ? (p.width > p.depth ? 'YZ' : 'XZ') : 'XY'
  const u = axis === 'YZ' ? 'y' : 'x',
    v = vertical ? 'z' : 'y'
  return {
    axis,
    x: mm(p[u]),
    y: mm(p[v]),
    w: mm(u === 'x' ? p.width : p.depth),
    h: mm(vertical ? p.height : p.depth),
  }
}
const esc = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function detailSheet(parts: Row[], scale: 5 | 10) {
  const p = parts[0]!
  const boxes = parts.map(sectionOf)
  const x = Math.min(...boxes.map((b) => b.x)),
    y = Math.min(...boxes.map((b) => b.y))
  const w = (Math.max(...boxes.map((b) => b.x + b.w)) - x) / scale,
    h = (Math.max(...boxes.map((b) => b.y + b.h)) - y) / scale
  const W = Math.max(210, Math.ceil(w + 88)),
    H = Math.max(148, Math.ceil(h + 94))
  const left = (W - w) / 2,
    base = (H + h) / 2
  const label = (n: number) => String(+n.toFixed(3))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="sans-serif" font-size="3.3" fill="#143a35"><defs><pattern id="cork" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#d2ede6"/><path d="M0 3L3 0" stroke="#52a990" stroke-width=".28"/></pattern></defs>
 <rect width="100%" height="100%" fill="white"/><text x="10" y="12" font-weight="bold" font-size="4.3">ARQON   /   REMATE DE ISOLAMENTO</text><text x="${W - 10}" y="12" text-anchor="end">1:${scale}   ·   ${boxes[0]!.axis}   ·   mm</text>
 <text x="10" y="20">${esc(p.target)}</text>
 <g transform="translate(${left} ${base})">
 ${boxes.map((b) => `<rect x="${(b.x - x) / scale}" y="${-(b.y + b.h - y) / scale}" width="${b.w / scale}" height="${b.h / scale}" fill="url(#cork)" stroke="#105846" stroke-width=".32"/>`).join('')}
 <path fill="none" stroke="#26473f" stroke-width=".2" d="M0 2V12 M${w} 2V12 M-2 10H${w + 2} M-2 0H-12 M-2 ${-h}H-12 M-10 2V${-h - 2}"/>
 <text text-anchor="middle" x="${w / 2}" y="8">${label(w * scale)}</text><text text-anchor="middle" transform="translate(-12 ${-h / 2}) rotate(-90)">${label(h * scale)}</text></g>
 <path stroke="#105846" stroke-width=".35" d="M10 ${H - 29}H${W - 10}"/>
 <text x="10" y="${H - 22}">${esc(p.material)} · e = ${mm(p.thickness)} mm   /   X × Y × Z</text>
 ${parts.map((q, i) => `<text x="10" y="${H - 15 + i * 6}">${i + 1}     ${[q.width, q.depth, q.height].map(mm).join(' × ')} mm</text>`).join('')}
 <path stroke="#105846" stroke-width="1" d="M${W - 40} ${H - 10}h${100 / scale}"/><text x="${W - 40}" y="${H - 14}">100 mm</text></svg>`
}
export function detailDXF(parts: Part[]) {
  return rectangleDXF(parts.map((p) => ({ ...sectionOf(p), layer: p.layer })))
}
export function rectangleDXF(
  parts: {
    x: number
    y: number
    w: number
    h: number
    layer: string
    polygon?: [number, number][]
  }[],
) {
  const layers = [...new Set(parts.map((p) => p.layer))]

  const lines: (string | number)[] = []
  const put = (...v: (string | number)[]) => lines.push(...v)
  put(
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1015',
    9,
    '$INSUNITS',
    70,
    4,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'TABLES',
    0,
    'TABLE',
    2,
    'LAYER',
    5,
    '10',
    330,
    '0',
    100,
    'AcDbSymbolTable',
    70,
    layers.length + 1,
  )
  let handle = 17
  for (const name of ['0', ...layers])
    put(
      0,
      'LAYER',
      5,
      (handle++).toString(16),
      330,
      '10',
      100,
      'AcDbSymbolTableRecord',
      100,
      'AcDbLayerTableRecord',
      2,
      name,
      70,
      0,
      62,
      name === '0' ? 7 : 3,
      6,
      'CONTINUOUS',
    )
  put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES')
  for (const p of parts) {
    const { x, y, w, h } = p
    put(
      0,
      'LWPOLYLINE',
      5,
      (handle++).toString(16),
      100,
      'AcDbEntity',
      8,
      p.layer,
      100,
      'AcDbPolyline',
      90,
      p.polygon?.length ?? 4,
      70,
      1,
      ...(
        p.polygon ?? [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ]
      ).flatMap(([a, b]) => [10, a!, 20, b!]),
    )
  }
  put(0, 'ENDSEC', 0, 'EOF')
  return lines.join('\r\n') + '\r\n'
}
