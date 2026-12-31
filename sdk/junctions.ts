import {placement} from './placement.js'
import type { Floor, Model, Wall } from './model.js'
import {infill} from './masonry.js'
import { slabs, wallProfile, openingDetail } from './details.js'
type XY = [number, number]

export function renderFrame(w: Wall, o: Wall['openings'][number]) {
  const set=placement(o)
  const depth = set?set.spec.depthMm/1000:Math.min(0.085, w.thickness)
  return {
    width: infill(w)?openingDetail(o).frame:Math.min(o.frame ?? 0.05, o.width / 5, o.height / 4),
    depth,
    reveal: set?set.outerMm/1000:(w.thickness - depth) / 2,
  }
}
function axes(w: Wall) {
  const a = Math.atan2(w.to[1] - w.from[1], w.to[0] - w.from[0]),
    c = Math.cos(a),
    s = Math.sin(a)
  return {
    point: (u: number, v: number): XY => [w.from[0] + u * c - v * s, w.from[1] + u * s + v * c],
    local: ([x, y]: XY): XY => [
      (x - w.from[0]) * c + (y - w.from[1]) * s,
      (y - w.from[1]) * c - (x - w.from[0]) * s,
    ],
  }
}
// Half-open scan line across the wall, alternating solid and void.
function cut(rings: XY[][], w: Wall, at: number) {
  const hits: number[] = [],
    local = axes(w).local
  for (const ring of rings) {
    const p = ring.map(local)
    p.forEach(([a, b], i) => {
      const [x, y] = p[(i + 1) % p.length]!
      if (a <= at !== x <= at) hits.push(b + ((y - b) * (at - a)) / (x - a))
    })
  }
  hits.sort((a, b) => a - b)
  const spans: XY[] = []
  for (let i = 1; i < hits.length; i += 2) spans.push([hits[i - 1]!, hits[i]!])
  return spans
}
function plates(f: Floor, roof: boolean) {
  const rooms = f.rooms.filter((r) => r.kind === 'room')
  if (roof) {
    const ring = f.envelope ?? f.construction?.boundary
    return f.roofThickness
      ? (ring ? [ring] : rooms.map((r) => r.boundary)).map((boundary) => ({
          rings: [boundary],
          thickness: f.roofThickness!,
          id: '@roof',
        }))
      : []
  }
  const data = slabs(f)
  if (data.length)
    return data.map((p) => ({
      rings: [p.geometry.boundary, ...p.geometry.voids],
      thickness: p.thickness,
      id: p.id,
    }))
  const stair = f.stair
  return f.slab > 0
    ? rooms.map((r) => {
        const rings = [r.boundary]
        if (stair?.room === r.name) {
          const { x, y, width: a, depth: b } = stair
          rings.push([
            [x, y],
            [x + a, y],
            [x + a, y + b],
            [x, y + b],
          ])
        }
        return { id: '@slab', rings, thickness: f.slab }
      })
    : []
}
export function junction(model: Model, f: Floor, w: Wall, opening?: string) {
  const o = opening ? w.openings.find((x) => x.id === opening) : undefined
  if (opening && !o) throw Error('Unknown opening')
  const at = o ? o.offset + o.width / 2 : Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]) / 2
  const outward = w.sides.length === 1 ? w.sides[0]?.split('.').pop() : undefined
  const flip = outward === 'north' || outward === 'west' ? -1 : 1
  const base = f.elevation + (w.baseOffset ?? 0),
    half = w.thickness / 2
  const layers = model.assemblies.find((a) => a.id === w.assembly)?.layers ?? [
    { material: '—', thickness: w.thickness },
  ]
  const next = model.floors[model.floors.indexOf(f) + 1]
  function edges(floor: Floor, roof = false) {
    return plates(floor, roof)
      .flatMap((p) =>
        cut(p.rings, w, at).map(([a, b]) => {
          const min = flip === 1 ? a : -b,
            max = flip === 1 ? b : -a
          const bottom = floor.elevation + (roof ? floor.height : -p.thickness)
          return {
            floor: floor.name,
            id: p.id,
            min,
            max,
            thickness: p.thickness,
            bottom,
            overlap: Math.max(0, Math.min(max, half) - Math.max(min, -half)),
          }
        }),
      )
      .filter((p) => p.max >= -half - 0.5 && p.min <= half + 0.5)
  }
  const sill = o ? f.sills?.find((s) => s.host === o.id && s.wall === w.id) : undefined
  const coords = axes(w)
  const profile = (wall: Wall) => wallProfile(wall).map(([u, v]) => axes(wall).point(u, v))
  return {
    floor: f.name,
    wall: w.id,
    at,
    base,
    top: base + w.height,
    thickness: w.thickness,
    profile: profile(w),
    layers: layers.map((l) => ({
      ...l,
      color: model.materials.find((m) => m.id === l.material)?.color ?? '#e8e4da',
    })),
    joints: w.joints.flatMap((j) => {
      const other = f.walls.find((x) => x.id === j.wall)
      if (!other) return []
      const point = coords.point(j.offset, 0),
        u = axes(other).local(point)[0]
      const end = (a: Wall, t: number) =>
        Math.min(Math.abs(t), Math.abs(Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]) - t)) <
        1e-5
      const ends = Number(end(w, j.offset)) + Number(end(other, u))
      const parallel = Math.abs(coords.local(other.to)[1] - coords.local(other.from)[1]) < 1e-6
      return [
        {
          id: j.wall,
          point,
          kind: parallel ? 'I' : ends === 2 ? 'L' : ends === 1 ? 'T' : 'X',
          profile: profile(other),
        },
      ]
    }),
    foot: edges(f),
    head: [...edges(f, true), ...(next ? edges(next) : [])],
    opening: o
      ? {
          ...o,
          frameSection: renderFrame(w, o),
          headroom: w.height - o.sill - o.height,
          sillPiece: sill ? { ...sill, across: sill.across * flip } : null,
        }
      : null,
  }
}
export type Junction = ReturnType<typeof junction>
const mm = (x: number) => Math.round(x * 10000) / 10
function section(
  d: Junction,
  mode: 'base' | 'head' | 'jamb' | 'joint' | 'sill' | 'lintel',
  index = 0,
) {
  const o = d.opening,
    half = d.thickness / 2
  const span = Math.max(mode === 'base' || mode === 'head' ? 0.94 : 0.56, d.thickness * 1.65)
  const u = 480 / span
  const shapes: string[] = []
  const rect = (x: number, y: number, width: number, h: number, color: string) => {
    if (width <= 0 || h <= 0) return
    const fill = /^#[0-9a-f]{6}$/i.test(color) ? color : '#dadad6'
    shapes.push(
      `<rect x="${x * u}" y="${-(y + h) * u}" width="${width * u}" height="${h * u}" fill="${fill}"/>`,
    )
  }
  let caption = '',
    shift = 0
  if (mode === 'joint') {
    const j = d.joints[index]!
    caption = j.kind + ' · ' + mm(d.thickness) + ' mm'
    for (const [i, p] of [d.profile, j.profile].entries())
      shapes.push(
        `<polygon points="${p.map(([x, y]) => [(x - j.point[0]) * u, (j.point[1] - y) * u].join(',')).join(' ')}" fill="${i ? '#ce9669' : '#8cb9b0'}" fill-opacity=".72"/>`,
      )
  } else {
    const jamb = mode === 'jamb',
      head = mode === 'head' || mode === 'lintel'
    const low = jamb ? -span : head ? (o ? -o.headroom : -span) : 0
    const high = jamb ? 0 : head ? 0 : o ? o.sill : span
    let x = -half
    for (const l of d.layers) {
      rect(x, low, l.thickness, high - low, l.color)
      x += l.thickness
    }
    const origin = head ? d.top : d.base
    if (!jamb) {
      for (const p of head ? d.head : d.foot)
        rect(p.min, p.bottom - origin, p.max - p.min, p.thickness, '#bfc4c1')
    }
    if (o) {
      const frame = o.frameSection
      const y = jamb ? 0 : head ? low - frame.width : high
      const threshold = !head && !jamb && o.kind === 'door'
      if (!threshold) rect(-frame.depth / 2, y, frame.depth, frame.width, '#344442')
      const glass = o.kind === 'window',
        panel = glass ? 0.016 : 0.04
      const length = jamb ? o.width : o.height
      rect(
        -panel / 2,
        head ? y - length : y + (threshold ? 0 : frame.width),
        panel,
        length,
        glass ? '#bddce3' : '#ab7951',
      )
      const s = o.sillPiece
      if (s && !jamb && !head)
        rect(s.across - s.depth / 2, s.top - s.thickness, s.depth, s.thickness, '#c89f72')
      shift = mode === 'sill' ? high : mode === 'lintel' ? low : 0
    }
    caption = jamb
      ? 'Aro · ' + mm(o!.frameSection.depth) + ' mm'
      : 'Cota · ' + mm(origin + shift) + ' mm'
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360"><rect width="480" height="360" fill="#f7f6f1"/><g transform="translate(240 ${164 + shift * u})" stroke="#304842" stroke-width="1.25">${shapes.join('')}</g><rect y="314" width="480" height="46" fill="#eef2ef"/><g fill="#203932" font-family="sans-serif" font-size="16"><text x="12" y="343">${caption}</text><path d="M288 332v9h${0.1 * u}v-9" fill="none" stroke="#203932" stroke-width="2"/><text x="389" y="344">100 mm</text></g></svg>`
}
export function diagrams(d: Junction) {
  return [
    { title: 'Arranque · laje', svg: section(d, 'base') },
    { title: 'Coroamento · laje ou cobertura', svg: section(d, 'head') },
    ...(d.opening
      ? [
          { title: 'Ombreira · planta', svg: section(d, 'jamb') },
          { title: d.opening.kind === 'door' ? 'Soleira' : 'Peitoril', svg: section(d, 'sill') },
          { title: 'Cabeça do vão', svg: section(d, 'lintel') },
        ]
      : []),
    ...d.joints.map((j, i) => ({ title: 'Encontro · ' + j.id, svg: section(d, 'joint', i) })),
  ]
}
export function rows(model: Model) {
  return model.floors.flatMap((f) =>
    f.walls.flatMap((w) =>
      (w.openings.length ? w.openings : [undefined]).map((o) => ({ w, f, o })),
    ),
  )
}
const esc = (x: string) =>
  x.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function detailBook(model: Model) {
  const sheets: string[] = []
  let size = 0
  for (const { f, w, o: opening } of rows(model)) {
    const d = junction(model, f, w, opening?.id),
      o = d.opening
    const title = [f.name, w.id, opening?.id].filter(Boolean).join(' / ')
    const contact = (plates: Junction['head']) =>
      plates.length
        ? plates
            .map(
              (p) =>
                esc(p.floor + ' ' + p.id) +
                ' · ' +
                mm(p.thickness) +
                ' mm · sobreposição ' +
                mm(p.overlap) +
                ' mm',
            )
            .join('<br>')
        : 'Sem interseção identificada'
    const sheet = `<article><h2>${esc(title)}</h2>
 <p>${mm(d.thickness)} mm &nbsp;·&nbsp; ${d.layers.map((l) => esc(l.material) + ' ' + mm(l.thickness)).join(' / ')}</p>
 <div class="grid">${diagrams(d)
   .map((x) => '<figure><figcaption>' + esc(x.title) + '</figcaption>' + x.svg + '</figure>')
   .join('')}</div>
 <div class="notes"><p><b>Base</b><br>${contact(d.foot)}</p><p><b>Topo</b><br>${contact(d.head)}</p>
 ${o ? `<p><b>Vão ${mm(o.width)} × ${mm(o.height)} mm</b><br>Aro visual ${mm(o.frameSection.width)} × ${mm(o.frameSection.depth)} mm · recuo ${mm(o.frameSection.reveal)} mm<br>${o.sillPiece ? esc(o.sillPiece.id) + ' · ' + mm(o.sillPiece.depth) + ' × ' + mm(o.sillPiece.thickness) + ' mm' : 'Sem peça de soleira ou peitoril declarada'}</p>` : ''}</div></article>`
    size += sheet.length
    if (size > 24000000) throw Error('Detail export exceeds 24 MB.')
    sheets.push(sheet)
  }
  if (!sheets.length) throw Error('No conventional walls')
  return `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Arqon · Pormenores</title><style>*{box-sizing:border-box}body{max-width:1260px;margin:auto;padding:3vw;background:#f3f2ee;color:#1b3d39;font:15px/1.5 system-ui}header{font-weight:bold;letter-spacing:2px}h1{font:normal clamp(28px,4vw,48px) Georgia;margin:18px 0}h2{font-size:20px}button,select{max-width:100%;padding:10px;font:inherit;border:1px solid #abbeba;background:white;color:inherit;border-radius:6px;margin:4px 0}button{background:#18584e;color:white;cursor:pointer}.grid,.notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,285px),1fr));gap:14px}figure{background:white;margin:0;padding:12px;break-inside:avoid}figcaption{font-weight:600;margin-bottom:8px}svg{display:block;width:100%}footer{border-top:1px solid #aeb8b3;padding-top:12px}body{overflow-wrap:anywhere}@page{size:A3 landscape;margin:12mm}@media print{select,button{display:none}body{padding:0;background:white}.grid{grid-template-columns:repeat(4,1fr)}}</style>
 <header>ARQON / ${esc(model.building)}</header><h1>Pormenores construtivos</h1>
 <select aria-label="Parede e vão"></select> <button onclick="print()">Imprimir ficha</button>
 ${sheets.join('')}
 <footer>Estudo geométrico · Medidas em mm. Corte no centro do vão ou da parede. Nas fachadas cardeais o exterior fica à esquerda. Encontros em planta pelos perfis das paredes. A sobreposição é uma projeção horizontal e não certifica apoio. Aros centrados com profundidade visual até 85 mm. Confirmar remates, fixações, isolamento e impermeabilização. Exclui formas livres e coberturas inclinadas.</footer>
 <script>const s=document.querySelector('select'),pages=document.querySelectorAll('article');pages.forEach(a=>s.add(new Option(a.querySelector('h2').textContent)));s.onchange=()=>pages.forEach((a,i)=>a.hidden=i!==s.selectedIndex);s.onchange()</script></html>`
}
