import type { Slats } from './model.js'

export interface SlatPiece {
  x: number
  y: number
  width: number
  depth: number
}

/** Each upright piece of a slat screen, in floor coordinates. */
export function slatPieces(s: Slats): SlatPiece[] {
  const pitch = s.slat + s.gap
  return Array.from({ length: s.count }, (_, i) => {
    const offset = i * pitch
    return s.alongX
      ? { x: s.x + offset, y: s.y, width: s.slat, depth: s.depth }
      : { x: s.x, y: s.y + offset, width: s.width, depth: s.slat }
  })
}
