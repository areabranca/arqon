import { formMesh } from './forms.js'
import { placement } from './placement.js'
import type { Wall, Sill } from './model.js'

// All five solids share the same longitudinal section. Keep a flat frame seat
// and pitch the exposed stone and tray from the seal towards the exterior.
export function sillSolids(w: Wall, s: Sill) {
  const o = w.openings.find((q) => q.id === s.host)
  const p = o && placement(o),
    d = p?.drainage
  if (!o || !p || !d) return []
  const sign = /[.](north|east)$/.test(w.sides[0]!) ? -1 : 1
  const top = (w.baseOffset ?? 0) + s.top
  const width = o.width * 1000,
    stop = p.stopMm,
    front = -d.overhangMm
  const lip = -p.spec.projectionMm!,
    g = p.spec.flashingMm!,
    drop = p.spec.dripMm!
  const parts: { kind: string; mesh: ReturnType<typeof formMesh> }[] = []
  function prism(kind: string, x: number, span: number, ring: [number, number][]) {
    const boundary = ring.map(([y, z]): [number, number] => [
      w.axis + sign * (y / 1000 - w.thickness / 2),
      top + z / 1000,
    ])
    if (sign < 0) boundary.reverse()
    parts.push({
      kind,
      mesh: formMesh({
        id: s.id,
        role: 'sill',
        at: w.start + x,
        plane: w.alongX ? 'yz' : 'xz',
        boundary,
        depth: span,
        shift: [0, 0],
        cuts: [],
        volume: 0,
      }),
    })
  }
  const back = front + s.depth * 1000,
    base = -s.thickness * 1000
  prism('stone', s.offset, s.width, [
    [front, base],
    [back, base],
    [back, 0],
    [stop, 0],
    [front, -d.stoneFallMm],
  ])
  const tip = -d.projectedFallMm
  prism('tray', o.offset, o.width, [
    [lip, tip],
    [stop, 0],
    [stop, g],
    [lip, tip + g],
  ])
  prism('drip', o.offset, o.width, [
    [lip, tip - drop],
    [lip + g, tip - drop],
    [lip + g, tip + (g * d.slopePct) / 100],
    [lip, tip],
  ])
  if (d.endDamMm)
    for (const x of [0, width - g]) {
      prism(x === 0 ? 'start-dam' : 'end-dam', o.offset + x / 1000, g / 1000, [
        [lip, tip + g],
        [stop, g],
        [stop, g + d.endDamMm],
        [lip, tip + g + d.endDamMm],
      ])
    }
  return parts
}
