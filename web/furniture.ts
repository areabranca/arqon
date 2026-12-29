import * as T from 'three'
export type Placement = {
  id: string
  at: number[]
  rotation?: number
  size?: number[]
  color?: string
  sku?: string
}
type Part = [number, number, number, number, number, number, number?]
// Local dimensions and centres. Display proxies never enter BIM selection or quantities.
const parts: Record<string, Part[]> = {
  sofa: [
    [2.81, 0.98, 0.45, 0, 0, 0.24],
    [2.81, 0.23, 0.52, 0, 0.35, 0.69],
    [0.16, 0.94, 0.33, -1.31, 0, 0.55],
    [0.16, 0.94, 0.33, 1.31, 0, 0.55],
  ],
  chair: [
    [1.13, 1, 0.46, 0, 0, 0.24],
    [1.13, 0.25, 0.53, 0, 0.35, 0.69],
    [0.16, 0.96, 0.29, -0.48, 0, 0.56],
    [0.16, 0.96, 0.29, 0.48, 0, 0.56],
  ],
  table: [
    [0.74, 0.74, 0.34, 0, 0, 0.17, 1],
    [1.31, 1.31, 0.064, 0, 0, 0.372, 1],
  ],
  rug: [[4, 3, 0.025, 0, 0, 0.0125]],
  curtain: [[1, 0.19, 3.13, 0, 0, 1.565]],
  art: [[2.08, 0.06, 1.51, 0, 0, 0.755]],
  plant: [
    [0.47, 0.47, 0.48, 0, 0, 0.24, 1],
    [0.06, 0.06, 1, 0, 0, 0.95, 1],
    [0.95, 0.95, 1.2, 0, 0, 1.56, 2],
  ],
  lamp: [
    [0.38, 0.38, 0.05, 0, 0, 0.025, 1],
    [0.026, 0.026, 1.4, 0, 0, 0.72, 1],
    [0.51, 0.51, 0.315, 0, 0, 1.44, 1],
  ],
  pendant: [
    [0.96, 0.96, 0.23, 0, 0, 0.145, 1],
    [0.015, 0.015, 0.83, 0, 0, 0.645, 1],
  ],
}
export function furnitureLayer(scene: T.Scene) {
  const group = new T.Group()
  scene.add(group)
  const box = new T.BoxGeometry(),
    round = new T.CylinderGeometry(0.5, 0.5, 1, 24),
    leaf = new T.SphereGeometry(0.5, 12, 8)
  function clear() {
    for (const o of group.children)
      (o as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material.dispose()
    group.clear()
  }
  return {
    update(items: Placement[], z: number) {
      clear()
      for (const p of items) {
        const shapes = parts[p.id]
        if (!Array.isArray(shapes)) continue
        const ratio = (i: number) =>
          p.size
            ? p.size[i]! /
              Math.max(...shapes.map((a) => a[i + 3]! + a[i]! / 2), ...shapes.map((a) => a[i]!))
            : 1
        const sx = ratio(0),
          sy = ratio(1),
          sz = ratio(2),
          r = ((p.rotation ?? 0) * Math.PI) / 180
        for (const [w, d, h, x, y, b, type] of shapes) {
          const m = new T.Mesh(
            type === 2 ? leaf : type ? round : box,
            new T.MeshStandardMaterial({ color: type === 2 ? 0x59744a : (p.color ?? 0xc4ac91) }),
          )
          m.scale.set(w * sx, h * sz, d * sy)
          m.rotation.y = r
          m.position.set(
            p.at[0]! + x * sx * Math.cos(r) - y * sy * Math.sin(r),
            z + p.at[2]! + b * sz,
            -p.at[1]! - x * sx * Math.sin(r) - y * sy * Math.cos(r),
          )
          group.add(m)
        }
      }
    },
    dispose() {
      clear()
      group.removeFromParent()
      box.dispose()
      round.dispose()
      leaf.dispose()
    },
  }
}
