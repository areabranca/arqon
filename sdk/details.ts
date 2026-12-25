import type { Model, Opening } from './model.js'

export function openingDetail(o: Opening) {
  const frame = o.frame ?? Math.min(0.055, o.width / 5, o.height / 5)
  const window = o.kind === 'window'
  const clearWidth = o.width - frame * (window ? 3 : 2)
  const clearHeight = o.height - frame * (window ? 2 : 1)
  const frameLength =
    2 * o.height + (window ? 2 : 1) * (o.width - 2 * frame) + (window ? clearHeight : 0)
  return { frame, clearWidth, clearHeight, frameLength, netArea: clearWidth * clearHeight }
}

export function detailSchedule(model: Model) {
  return model.floors.flatMap((floor) => {
    const rows = floor.walls.flatMap((w) =>
      w.openings.map((o) => ({
        floor: floor.name,
        id: o.id,
        host: w.id,
        kind: o.kind,
        swing: o.swing ?? null,
        width: o.width,
        height: o.height,
        grossArea: o.width * o.height,
        ...openingDetail(o),
      })),
    )
    const thickness = floor.roofThickness
    const area = floor.rooms.reduce((n, r) => n + (r.kind === 'room' ? r.area : 0), 0)
    return [
      ...rows,
      ...(thickness
        ? [
            {
              floor: floor.name,
              id: '@roof',
              kind: 'roof' as const,
              thickness,
              grossArea: area,
              volume: area * thickness,
            },
          ]
        : []),
    ]
  })
}

export function slabs(f: Model['floors'][number]) {
  if (!f.construction?.boundary.length) return []
  return [{ geometry: f.construction, thickness: f.slab }, ...(f.extraSlabs ?? [])].map(
    (plate, i) => ({ ...plate, id: '@slab' + (i ? i + 1 : '') }),
  )
}

export function wallProfile(w: Model['floors'][number]['walls'][number]): [number, number][] {
  const a = w.solidStart - w.start,
    b = w.solidEnd - w.start,
    r = w.thickness / 2
  const [u, v] = w.mitre ?? [0, 0]
  return [
    [a - u * r, -r],
    [b - v * r, -r],
    [b + v * r, r],
    [a + u * r, r],
  ]
}
