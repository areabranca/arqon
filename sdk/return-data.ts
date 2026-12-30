import type { Model } from './model.js'

export type ReturnPiece = {
  target: string
  floor: string
  wall: string
  material: string
  x: number
  y: number
  z: number
  width: number
  depth: number
  height: number
  thickness: number
}
export const authored = new WeakMap<Model, ReturnPiece[]>()
export function returnSchedule(m: Model) {
  const pieces = authored.get(m) ?? []
  const rows = new Map<
    string,
    { material: string; floor: string; volumeM3: number; areaM2: number }
  >()
  for (const p of pieces) {
    const key = JSON.stringify([p.floor, p.material])
    const row = rows.get(key) ?? { material: p.material, floor: p.floor, volumeM3: 0, areaM2: 0 }
    const v = p.width * p.depth * p.height
    row.volumeM3 += v
    row.areaM2 += v / p.thickness
    rows.set(key, row)
  }
  return {
    pieces,
    quantities: [...rows.values()].map((q) => ({
      ...q,
      volumeM3: +q.volumeM3.toFixed(9),
      areaM2: +q.areaM2.toFixed(6),
    })),
  }
}
