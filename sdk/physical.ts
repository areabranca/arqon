import {infill} from './masonry.js'
import { systems, choices, type System } from './facade.js'
import type { Model, Wall } from './model.js'

// All cuts are wall-local millimetres. Stock proxies are visual, never load-rated.
export type Part = {
  kind: string
  phase: number
  color: string
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
}
export const names: Record<System, string> = {
  masonry: 'Alvenaria',
  lsf: 'LSF',
  icf: 'ICF',
  concrete: 'Betão armado',
  timber: 'Madeira',
  clt: 'CLT',
}
export const phases = ['Estrutura', 'Fecho', 'Isolamento', 'Acabamentos']
const mm = (v: number) => Math.round(v * 1000)
type Cut = { x: number; z: number; r: number; t: number }
function subtract(a: Cut, b: Cut) {
  const x = Math.max(a.x, b.x),
    r = Math.min(a.r, b.r),
    z = Math.max(a.z, b.z),
    t = Math.min(a.t, b.t)
  if (x >= r || z >= t) return [a]
  return [
    { ...a, r: x },
    { ...a, x: r },
    { x, r, z: a.z, t: z },
    { x, r, z: t, t: a.t },
  ].filter((p) => p.x < p.r && p.z < p.t)
}
export function assemblySystem(m: Model, w: Wall) {
  const a = m.assemblies.find((a) => a.id === w.assembly)
  if (!a) return
  const prefix = a.layers[0]?.material.match(/^(ArqX*)RenderCoat$/)?.[1]
  if (!prefix) return
  return choices.find(
    (k) =>
      systems[k].length === a.layers.length &&
      systems[k].every(
        ([id, n], i) => prefix + id === a.layers[i]!.material && n === mm(a.layers[i]!.thickness),
      ),
  )
}
export function wallParts(w: Wall, kind: System, limit = 30000) {
  const layers = systems[kind],
    total = layers.reduce((v, [, n]) => v + n, 0)
  if (mm(w.thickness) !== total) throw Error('Wall thickness differs from assembly')
  const a = mm(w.solidStart - w.start),
    b = mm(w.solidEnd - w.start),
    h = mm(w.height)
  const holes = w.openings.map((o) => ({
    x: mm(o.offset),
    r: mm(o.offset + o.width),
    z: mm(o.sill),
    t: mm(o.sill + o.height),
  }))
  const parts: Part[] = []
  let work = 0
  function box(
    label: string,
    phase: number,
    color: string,
    x: number,
    y: number,
    z: number,
    r: number,
    d: number,
    t: number,
    extra: Cut[] = [],
  ) {
    if (x >= r || y >= d || z >= t) return
    let slices = [{ x, z, r, t }]
    for (const list of [holes, extra])
      for (const hole of list) {
        work += slices.length + 1
        if (work > 3000000) throw Error('Too many wall cuts')
        if (hole.r > x && hole.x < r && hole.t > z && hole.z < t)
          slices = slices.flatMap((s) => subtract(s, hole))
      }
    for (const p of slices) {
      if (parts.length >= limit) throw Error('Too many physical parts')
      parts.push({
        kind: label,
        phase,
        color,
        x: p.x,
        y,
        z: p.z,
        width: p.r - p.x,
        depth: d - y,
        height: p.t - p.z,
      })
    }
  }
  function course(
    label: string,
    color: string,
    y: number,
    d: number,
    length: number,
    rise: number,
    phase: number,
    extra: Cut[] = [],
  ) {
    for (let z = 0; z < h; z += rise)
      for (let x = a - (((z / rise) % 2) * length) / 2; x < b; x += length) {
        box(
          label,
          phase,
          color,
          Math.max(a, x),
          y,
          z,
          Math.min(x + length, b),
          d,
          Math.min(h, z + rise),
          extra,
        )
      }
  }
  let y = 0
  for (const [id, n] of layers) {
    const d = y + n
    switch (id) {
      case 'ClayBlock': {
        const lintels: Cut[] = []
        for (const o of holes) {
          const l = {
            x: Math.max(a, o.x - 150),
            r: Math.min(b, o.r + 150),
            z: o.t,
            t: Math.min(h, o.t + 180),
          }
          if (l.t > l.z) {
            box('Verga', 0, '#999890', l.x, y, l.z, l.r, d, l.t, lintels)
            lintels.push(l)
          }
        }
        course('Bloco cerâmico', '#c77c52', y, d, 400, 200, 0, lintels)
        break
      }
      case 'SteelStudZone':
      case 'TimberStudZone': {
        const steel = id === 'SteelStudZone',
          v = steel ? 40 : 45,
          th = steel ? 2 : v,
          c = steel ? '#7594a6' : '#c59460'
        // Give jambs precedence over the regular grid. Tracks are clipped at door thresholds.
        const posts: number[] = []
        for (const x of [a, b - v, ...holes.flatMap((o) => [o.x - v, o.r])]) {
          if (x >= a && x + v <= b && !posts.some((p) => Math.abs(p - x) < v)) posts.push(x)
        }
        for (let x = a + 600; x + v <= b; x += 600) {
          if (posts.length > 10000) throw Error('Stud grid too large')
          if (!posts.some((p) => Math.abs(p - x) < v)) posts.push(x)
        }
        const trims: Cut[] = []
        function track(label: string, x: number, r: number, z: number, t: number) {
          const height = t - z
          if (height <= 0) return
          if (steel) {
            box(label, 0, c, x, y, z, r, d, z + Math.min(th, height), trims)
            for (const edge of [y, d - th])
              box(label, 0, c, x, edge, z + th, r, edge + th, t, trims)
          } else box(label, 0, c, x, y, z, r, d, t, trims)
          trims.push({ x, r, z, t })
        }
        track('Guia inferior', a, b, 0, Math.min(v, h))
        track('Guia superior', a, b, Math.max(0, h - v), h)
        for (const o of holes) {
          track('Travessa superior', o.x, o.r, o.t, Math.min(o.t + v, h))
          track('Travessa inferior', o.x, o.r, Math.max(0, o.z - v), o.z)
        }
        for (const x of posts) {
          const label = steel ? 'Perfil C' : 'Montante'
          box(label, 0, c, x, y, 0, x + th, d, h, trims)
          if (steel)
            for (const edge of [y, d - th])
              box('Aba do perfil C', 0, c, x + th, edge, 0, x + v, edge + th, h, trims)
        }
        break
      }
      case 'CrossLaminated':
        for (let i = 0; i < 5; i++)
          for (let x = a; x < b; x += 2400)
            box(
              'CLT · lâmina ' + (i + 1),
              0,
              i % 2 ? '#b48258' : '#dfba86',
              x,
              y + (i * n) / 5,
              0,
              Math.min(x + 2400, b),
              y + ((i + 1) * n) / 5,
              h,
            )
        break
      case 'ReinforcedCore':
        for (let x = a + 75; x + 10 <= b; x += 250)
          for (const row of [y + 35, d - 45])
            box('Varão vertical', 0, '#88523c', x, row, 0, x + 10, row + 10, h)
        for (let z = 75; z + 10 < h; z += 250)
          for (const row of [y + 45, d - 55])
            box('Varão horizontal', 0, '#88523c', a, row, z, b, row + 10, z + 10)
        box('Betão', 1, '#a5a49f', a, y, 0, b, d, h)
        break
      case 'CastCore':
        box('Núcleo ICF', 0, '#9b9c99', a, y, 0, b, d, h)
        break
      case 'FacadeEPS':
        if (kind === 'icf') course('Cofragem EPS', '#e0dccb', y, d, 1200, 300, 1)
        else box('EPS', 2, '#d7d4be', a, y, 0, b, d, h)
        break
      case 'ServiceZone':
        break
      case 'CementBoard':
      case 'Sheathing':
        box('Placa', 1, id === 'CementBoard' ? '#9caaa8' : '#cfaa75', a, y, 0, b, d, h)
        break
      default:
        box(
          id === 'RenderCoat' ? 'Reboco' : 'Revestimento interior',
          3,
          '#f8f3e7',
          a,
          y,
          0,
          b,
          d,
          h,
        )
    }
    y = d
  }
  return parts
}
export function physical(m: Model) {
  const walls = [],
    skipped: string[] = []
  let count = 0
  for (const f of m.floors)
    for (const w of f.walls) {
      const id = f.name + '/' + w.id,
        mapped = infill(w), system = mapped ? "masonry" as const : assemblySystem(m, w)
      const side = w.sides[0]?.split('.').pop()
      if (
        !system ||
        w.sides.length !== 1 ||
        !side ||
        !['north', 'south', 'east', 'west'].includes(side) ||
        w.mitre
      ) {
        skipped.push(id)
        continue
      }
      const parts = mapped?.units ?? wallParts(w, system, 30000 - count)
      if(parts.length+count>30000)throw Error("Too many parts")
      count += parts.length
      walls.push({
        id,
        floor: f.name,
        wall: w.id,
        system,
        from: w.from,
        to: w.to,
        elevation: f.elevation + (w.baseOffset ?? 0),
        thickness: w.thickness,
        flip: side === 'north' || side === 'west' ? -1 : 1,
        parts,
      })
    }
  return { building: m.building, units: 'local-mm/world-m', count, walls, skipped }
}
