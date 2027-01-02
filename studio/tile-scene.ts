import * as T from 'three'
import clip, { type Polygon, type Ring } from 'polygon-clipping'
import earcut from 'earcut'
import { openingDetail } from '../sdk/details.js'
import { roomSurfaces, reversedElevation, tiledSurfaces } from '../sdk/surfaces.js'
import type { Floor, Material, Room } from '../sdk/model.js'
import {
  arrangeTiles,
  surfaceKey,
  type TileLayout,
  type TilePatterns,
  type TileRegion,
  type TileRect,
} from '../sdk/tile-layout.js'
import { tileGrid } from '../web/tile-material.js'

const rectangle = ({ left: x, right: u, bottom: y, top: v }: TileRect): Polygon => [
  [
    [x, y],
    [u, y],
    [u, v],
    [x, v],
    [x, y],
  ],
]
const overlaps = (a: TileRect, b: TileRect) =>
  a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom
const offset = (ring: Ring) => ring.map(([a, b]) => new T.Vector2(a / 1000, b / 1000))

// Bake the coloured regions into one draw call per finish. A notch can touch
// the outer edge, so simply adding it as a hole in a Three shape is insufficient.
export function finishGeometry(l: TileLayout, regions: TileRegion[], selected: boolean) {
  const pos: number[] = [],
    colors: number[] = []
  const full = new T.Color(selected ? '#aae0d1' : '#dce9e6'),
    cut = new T.Color(selected ? '#ffd19a' : '#eadbc7')
  for (const r of regions) {
    const openings = l.holes.filter((h) => overlaps(r, h)).map(rectangle)
    const shape = r.polygon ?? rectangle(r)
    const parts = r.polygon || !openings.length ? [shape] : clip.difference(shape, ...openings)
    for (const poly of parts) {
      const holes: number[] = [],
        points: number[] = []
      for (const ring of poly) {
        if (points.length) holes.push(points.length / 2)
        for (const [x, y] of ring) points.push(x / 1000, y / 1000)
      }
      const color = r.cut ? cut : full
      for (const idx of earcut(points, holes)) {
        pos.push(points[2 * idx]!, points[2 * idx + 1]!, 0)
        colors.push(color.r, color.g, color.b)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

export function buildTileRoom(
  floor: Floor,
  room: Room,
  layouts: TileLayout[],
  changes: TilePatterns,
  active: string,
  materials: Material[] = [],
) {
  const group = new T.Group()
  const { edges } = roomSurfaces(floor, room)
  const reverse = reversedElevation(room)
  const minX = Math.round(Math.min(...edges.map((e) => e.from[0])) * 1000) / 1000
  const minY = Math.round(Math.min(...edges.map((e) => e.from[1])) * 1000) / 1000
  const floorPlane = new T.Group()
  floorPlane.position.set(minX, 0, -minY)
  floorPlane.rotation.x = -Math.PI / 2
  group.add(floorPlane)
  const wallPlanes = edges.map((edge) => {
    const plane = new T.Group()
    plane.userData.hasOpening = edge.openings.length > 0
    const [x, y] = reverse ? edge.to : edge.from
    const [u, v] = reverse ? edge.from : edge.to
    plane.position.set(x, 0, -y)
    plane.rotation.y = Math.atan2(v - y, u - x)
    group.add(plane)
    return plane
  })
  // Front faces only: the wall nearest the camera opens up as the user orbits.
  const background = (
    plane: T.Group,
    polys: Polygon[],
    z = 0,
    color: T.ColorRepresentation = '#f0f3f2',
  ) => {
    const shapes = polys.map(([outer, ...holes]) => {
      const shape = new T.Shape(offset(outer!))
      shape.holes = holes.map((h) => new T.Path(offset(h)))
      return shape
    })
    if (!shapes.length) return
    const mesh = new T.Mesh(new T.ShapeGeometry(shapes), new T.MeshStandardMaterial({ color }))
    mesh.position.z = z
    plane.add(mesh)
  }
  const ring: Ring = edges.map(({ from: [x, y] }) => [(x - minX) * 1000, (y - minY) * 1000])
  const stair = floor.stair
  const footprint =
    stair?.room === room.name
      ? clip.difference(
          [ring],
          rectangle({
            left: (stair.x - minX) * 1000,
            right: (stair.x + stair.width - minX) * 1000,
            bottom: (stair.y - minY) * 1000,
            top: (stair.y + stair.depth - minY) * 1000,
          }),
        )
      : [[ring]]
  background(floorPlane, footprint)
  for (const [i, edge] of edges.entries()) {
    const plane = wallPlanes[i]!
    const wall = rectangle({
      left: 0,
      right: edge.length * 1000,
      bottom: 0,
      top: floor.height * 1000,
    })
    const holes: Polygon[] = []
    for (const hole of edge.openings) {
      const x = reverse ? edge.length - hole.end : hole.start,
        y = hole.bottom
      const w = hole.end - hole.start,
        h = hole.top - hole.bottom
      holes.push(
        rectangle({ left: x * 1000, right: (x + w) * 1000, bottom: y * 1000, top: (y + h) * 1000 }),
      )
      const o = floor.walls.flatMap((w) => w.openings).find((o) => o.id === hole.id)
      if (!o) continue
      const { frame: f } = openingDetail(o)
      const window = o.kind === 'window'
      // The neutral frame marks the opening. The panels are schematic context.
      function panel(
        a: number,
        b: number,
        width: number,
        height: number,
        z: number,
        color: string,
      ) {
        if (width <= 0 || height <= 0) return
        const part = new T.Mesh(
          new T.PlaneGeometry(width, height),
          new T.MeshStandardMaterial({ color }),
        )
        part.position.set(x + a + width / 2, y + b + height / 2, z)
        plane.add(part)
      }
      panel(0, 0, w, h, 0, '#405560')
      panel(
        f,
        window ? f : 0,
        w - 2 * f,
        h - f * (window ? 2 : 1),
        0.001,
        window ? '#acd3e3' : '#bb926f',
      )
      if (window && o.family !== 'single') panel((w - f) / 2, 0, f, h, 0.002, '#405560')
    }
    background(plane, holes.length ? clip.difference(wall, ...holes) : [wall])
  }
  // Continuous finishes (e.g. paint) have an area but no tile grid.
  for (const t of floor.tiling ?? []) {
    if (t.room !== room.name) continue
    const material = materials.find((m) => m.id === t.material)
    if (!material || material.tileSize) continue
    for (const { index, edge, holes } of tiledSurfaces(floor, t)) {
      const left = t.offset ?? 0
      const face = rectangle({
        left: left * 1000,
        right: (left + edge.length) * 1000,
        bottom: t.base * 1000,
        top: (t.base + t.height) * 1000,
      })
      const voids = holes.map((o) =>
        rectangle({
          left: (left + (reverse ? edge.length - o.end : o.start)) * 1000,
          right: (left + (reverse ? edge.length - o.start : o.end)) * 1000,
          bottom: o.bottom * 1000,
          top: o.top * 1000,
        }),
      )
      background(
        wallPlanes[index]!,
        voids.length ? clip.difference(face, ...voids) : [face],
        0.004,
        material.color,
      )
    }
  }
  for (const original of layouts) {
    const key = surfaceKey(original.element, original.edge)
    const regions: TileRegion[] = []
    const l = arrangeTiles(original, changes.get(key) ?? original.pattern, false, regions)
    if (l.areaOnly || !regions.length) continue
    const mesh = new T.Mesh(
      finishGeometry(l, regions, key === active),
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    )
    mesh.userData.tileKey = key
    tileGrid(mesh, [l.tileWidthMm, l.tileHeightMm], l.pattern, { kind: 'local' })
    if (l.edge === null) {
      floorPlane.add(mesh)
      mesh.position.z = 0.002
    } else {
      const host = floor.tiling?.find((t) => floor.name + '.' + t.id === l.element)
      mesh.position.set(host?.offset ?? 0, host?.base ?? 0, 0.004)
      wallPlanes[l.edge]!.add(mesh)
    }
  }
  return group
}

export function disposeTileRoom(group: T.Group) {
  group.traverse((object) => {
    if (object instanceof T.Mesh) {
      object.geometry.dispose()
      object.material.dispose()
    }
  })
  group.clear()
}
