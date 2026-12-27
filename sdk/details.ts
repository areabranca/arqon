import type { Model, Opening, Shutter } from './model.js'

export function openingDetail(o: Opening) {
  const frame = o.frame ?? Math.min(0.055, o.width / 5, o.height / 5)
  const window = o.kind === 'window'
  const mullion = window && o.family !== 'single'
  const clearWidth = o.width - frame * (mullion ? 3 : 2)
  const clearHeight = o.height - frame * (window ? 2 : 1)
  const frameLength =
    2 * o.height + (window ? 2 : 1) * (o.width - 2 * frame) + (mullion ? clearHeight : 0)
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
        family: o.family ?? null,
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

/** Explorer plates. Automatic floors expose the storey slab even without an explicit boundary. */
export function listedSlabs(f: Model['floors'][number]) {
  const plates = slabs(f)
  if (plates.length) return plates
  if (!(f.slab > 0) || !f.rooms.length) return []
  return [
    {
      id: '@slab',
      thickness: f.slab,
      geometry: {
        boundary: [] as [number, number][],
        voids: [] as [number, number][][],
        netArea: f.rooms.reduce((n, r) => n + r.area, 0),
      },
    },
  ]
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

// Width and height describe the wall cut. Clear area excludes frame and mullion.
export function openingSchedule(model: Model) {
  return model.floors.flatMap((f) =>
    f.walls.flatMap((w) =>
      w.openings.map((o) => {
        const detail = openingDetail(o)
        const family = o.family ?? (o.kind === 'window' ? 'double' : 'single')
        const count = family === 'double' ? 2 : 1
        const roughM2 = o.width * o.height
        const clearM2 = detail.netArea
        const frameM2 = roughM2 - clearM2
        const depth = w.thickness * 0.85
        const panelDepth = o.kind === 'window' ? depth * 0.23 : Math.min(depth, 0.04)
        const detailed = !!o.frame && (!!f.construction || !!o.family)
        return {
          id: f.name + '.' + o.id,
          host: f.name + '.' + w.id,
          kind: o.kind,
          family,
          detailed,
          width: o.width,
          height: o.height,
          roughM2,
          clearM2,
          frameM2,
          panelWidth: detail.clearWidth / count,
          panelHeight: detail.clearHeight,
          fillM3: detailed ? frameM2 * depth + clearM2 * panelDepth : roughM2 * depth,
        }
      }),
    ),
  )
}

/** Drawn thickness of a shutter curtain, in metres. */
export const CURTAIN = 0.02
/** Distance from the wall axis to the curtain, positive towards the left side of the wall. */
export function curtainOffset(s: Shutter, thickness: number) {
  const face = thickness / 2
  // Inside a wall the curtain runs just behind the outer face.
  if (s.mount === 'wall') return -s.indoor * Math.max(face - 0.03, 0)
  return (s.mount === 'inside' ? 1 : -1) * s.indoor * (face + 0.03)
}
