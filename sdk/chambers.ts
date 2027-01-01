import { formMesh } from './forms.js'
import type { Model } from './model.js'
type Point = [number, number, number]
type Node = { id: string; kind: string; point: Point }
type Link = [string, string, number]
type Mesh = ReturnType<typeof formMesh>
export type BoxSpec = {
  node: string
  size: number
  wall: number
  rim: number
  bottom: number
  inverts: Record<string, number>
  basin?: string
  areaM2?: number
  coefficient?: number
}
type Port = { other: string; side: string; invert: number; mm: number; point: Point; out: boolean }
const int = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= 1000000
const validKey = (s: string) => typeof s === 'string' && /^[A-Za-z_]\w{0,47}$/.test(s)
export function chambers(
  rows: BoxSpec[],
  nodes: Map<string, Node>,
  links: Link[],
  issue: (code: string, id: string) => void,
  drains: {name:string, drain:import('./model.js').PerimeterDrain}[] = [],
) {
  if (!Array.isArray(rows) || rows.length > 64) throw Error('Use up to 64 chamber details')
  const ids = new Set<string>(),
    basins = new Set<string>()
  const result = rows.map((s) => {
    const n = nodes.get(s?.node)
    if (!n || !['chamber', 'gully', 'trap'].includes(n.kind) || ids.has(s.node))
      throw Error('Expected one detail per chamber, gully or trap')
    ids.add(s.node)
    const { size, wall, rim, bottom, inverts } = s
    const grate = n.kind === 'gully'
    if (
      Object.keys(s).some(
        (k) =>
          ![
            'node',
            'size',
            'wall',
            'rim',
            'bottom',
            'inverts',
            ...(grate ? ['basin', 'areaM2', 'coefficient'] : []),
          ].includes(k),
      ) ||
      ![size, wall, rim, bottom].every(int) ||
      size > 5000 ||
      wall < 10 ||
      size <= 2 * wall + 60 ||
      rim - bottom <= wall + 30 ||
      !inverts ||
      typeof inverts !== 'object' ||
      Array.isArray(inverts) ||
      Object.values(inverts).some((v) => !int(v))
    )
      throw Error('Check chamber dimensions, clear depth and invert map at ' + n.id)
    if (grate) {
      if (
        !s.basin ||
        !validKey(s.basin) ||
        basins.has(s.basin) ||
        typeof s.areaM2 !== 'number' ||
        !(s.areaM2 > 0 && s.areaM2 <= 1e6) ||
        typeof s.coefficient !== 'number' ||
        !(s.coefficient >= 0 && s.coefficient <= 1)
      )
        throw Error('Expected a unique surface basin, area and runoff coefficient')
      basins.add(s.basin)
    }
    const [x, y, z] = n.point,
      r = size / 2,
      inner = r - wall
    const ports: Port[] = []
    const incoming = links.filter((q) => q[1] === n.id)
    if (
      incoming.length !== Object.keys(inverts).length ||
      incoming.some((q) => !Object.hasOwn(inverts, q[0]))
    )
      throw Error('Specify every incoming invert at ' + n.id)
    for (const [a, b, mm] of links) {
      if (a !== n.id && b !== n.id) continue
      const out = a === n.id,
        other = out ? b : a,
        target = nodes.get(other)
      if (!target || !int(mm) || mm <= 0) throw Error('Invalid pipe at ' + n.id)
      const dx = target.point[0] - x,
        dy = target.point[1] - y
      if (!!dx === !!dy) throw Error('Use a bend for an axial side connection at ' + n.id)
      const side = dx ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'N' : 'S'
      const invert = out ? z - mm / 2 : inverts[other]!
      if (
        mm >= 2 * inner ||
        invert <= bottom + wall ||
        invert + mm >= rim - 30 ||
        ports.some((p) => p.side === side)
      )
        throw Error('Use one clear port per face between base and lid at ' + n.id)
      ports.push({
        other,
        side,
        invert,
        mm,
        out,
        point: [x + r * Math.sign(dx), y + r * Math.sign(dy), invert + mm / 2],
      })
    }
    // A drain must terminate on the outside face, normal to it in plan.
    const extra: Port[] = []
    for(const {name,drain:d} of drains){
      if(d.chamber!==n.id)continue
      const end=d.path.at(-1)!, prev=d.path.at(-2)!
      const dx=end[0]-x,dy=end[1]-y
      const side=dx>0?'E':dx<0?'W':dy>0?'N':'S'
      const invert=end[2]-d.diameter/2
      if(!((Math.abs(dx)===r&&dy===0&&prev[1]===y&&(prev[0]-end[0])*dx>0)||
           (Math.abs(dy)===r&&dx===0&&prev[0]===x&&(prev[1]-end[1])*dy>0)) ||
        d.diameter>=2*inner || invert<=bottom+wall || invert+d.diameter>=rim-30 || ports.some(p=>p.side===side)) continue
      extra.push({other:name,side,invert,mm:d.diameter,point:end,out:false})
    }
    for(const p of extra)if(extra.filter(q=>q.side===p.side).length===1)ports.push(p)
    const outlet = ports.find((p) => p.out)
    if (!outlet) throw Error('Detailed chamber needs an outlet at ' + n.id)
    if (ports.some((p) => !p.out && p.invert < outlet.invert)) issue('raisedOutlet', n.id)
    const sump = outlet.invert - bottom - wall
    const mesh: Mesh = { vertices: [], faces: [] }
    function solid(
      plane: string,
      at: number,
      d: number,
      u: number,
      v: number,
      w: number,
      h: number,
      port?: Port,
    ) {
      const boundary: [number, number][] = [
        [u, v],
        [u + w, v],
        [u + w, v + h],
        [u, v + h],
      ]
      const cut: [number, number][] = port
        ? Array.from({ length: 16 }, (_, i) => [
            u + w / 2 + (port.mm / 2) * Math.cos((i * Math.PI) / 8),
            port.invert + port.mm / 2 + (port.mm / 2) * Math.sin((i * Math.PI) / 8),
          ])
        : []
      const part = formMesh({
        id: n!.id,
        role: 'solid',
        plane,
        at,
        depth: d,
        shift: [0, 0],
        volume: 0,
        boundary,
        cuts: port ? [{ boundary: cut, depth: d }] : [],
      })
      const offset = mesh.vertices.length
      for (const [a, b, c] of part.vertices) mesh.vertices.push([a / 1000, b / 1000, c / 1000])
      for (const [a, b, c] of part.faces) mesh.faces.push([a + offset, b + offset, c + offset])
    }
    solid('xy', bottom, wall, x - r, y - r, size, size)
    for (const side of ['N', 'S', 'E', 'W']) {
      const along = side === 'N' || side === 'S',
        extent = along ? r : inner
      solid(
        along ? 'xz' : 'yz',
        (along ? y : x) + (side === 'N' || side === 'E' ? inner : -r),
        wall,
        (along ? x : y) - extent,
        bottom + wall,
        extent * 2,
        rim - bottom - wall - 30,
        ports.find((p) => p.side === side),
      )
    }
    if (grate) {
      solid('xy', rim - 30, 30, x - r, y - r, size, wall)
      solid('xy', rim - 30, 30, x - r, y + inner, size, wall)
      for (let i = 0; i < 9; i++)
        solid('xy', rim - 30, 30, x - r + (i * size) / 8.5, y - inner, size / 17, inner * 2)
    } else solid('xy', rim - 30, 30, x - r, y - r, size, size)
    return {
      spec: s,
      id: n.id,
      kind: n.kind,
      x,
      y,
      ports,
      outlet: outlet.invert,
      sump,
      storageL: +((4 * inner * inner * sump) / 1e6).toFixed(4),
      mesh,
    }
  })
  for (const n of nodes.values())
    if ((n.kind === 'gully' || n.kind === 'trap') && !ids.has(n.id))
      throw Error('Missing detailed inlet or trap ' + n.id)
  return result
}
export function checkObstacles(
  m: Model,
  floor: string,
  boxes: ReturnType<typeof chambers>,
  pipes: { from: string; to: string; start: Point; end: Point; mm: number }[],
  issue: (code: string, id: string) => void,
) {
  for (const b of boxes) {
    const { rim, bottom, size } = b.spec
    const r = size / 2
    for (const q of boxes)
      if (
        q !== b &&
        Math.max(Math.abs(q.x - b.x), Math.abs(q.y - b.y)) < r + q.spec.size / 2 &&
        bottom < q.spec.rim &&
        rim > q.spec.bottom
      )
        issue('boxConflict', b.id)
    for (const p of pipes) {
      if (p.from === b.id || p.to === b.id) continue
      let lo = 0,
        hi = 1
      const min = [b.x - r, b.y - r, bottom],
        max = [b.x + r, b.y + r, rim]
      for (let i = 0; i < 3; i++) {
        const a = p.start[i]!,
          d = p.end[i]! - a,
          l = min[i]! - p.mm / 2,
          h = max[i]! + p.mm / 2
        if (!d) {
          if (a < l || a > h) lo = 2
          continue
        }
        const u = (l - a) / d,
          v = (h - a) / d
        lo = Math.max(lo, Math.min(u, v))
        hi = Math.min(hi, Math.max(u, v))
      }
      if (lo <= hi) issue('pipeConflict', b.id)
    }
    for (const q of m.floors.find((f) => f.name === floor)?.members ?? []) {
      if (!['column', 'beam'].includes(q.kind)) continue
      if (
        q.x * 1000 < b.x + r &&
        (q.x + q.width) * 1000 > b.x - r &&
        q.y * 1000 < b.y + r &&
        (q.y + q.depth) * 1000 > b.y - r &&
        q.elevation * 1000 < rim &&
        (q.elevation + q.height) * 1000 > bottom
      )
        issue('frameConflict', b.id)
    }
  }
}
