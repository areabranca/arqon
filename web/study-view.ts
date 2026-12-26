import * as T from 'three'
export interface ViewStudy {
  north: number
  dimensions: 'off' | 'model' | 'selection'
  sun?: [number, number, number]
  stress?: Record<string, number | null>
}
export function studyView(
  canvas: HTMLCanvasElement,
  camera: T.Camera,
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  light: T.DirectionalLight,
  sky: T.HemisphereLight,
) {
  const container = document.createElement('div')
  container.className = 'study-overlay'
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const compass = document.createElement('div')
  compass.className = 'study-compass'
  compass.innerHTML = '<span>N</span><i></i>'
  container.append(svg, compass)
  canvas.parentElement!.append(container)
  const plane = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShadowMaterial({ opacity: 0.32, color: 0x233d55 }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.receiveShadow = true
  plane.visible = false
  scene.add(plane, light.target)
  light.shadow.mapSize.set(2048, 2048)
  renderer.shadowMap.type = T.PCFSoftShadowMap
  let state: ViewStudy = { north: 0, dimensions: 'off' }
  let bounds = new T.Box3()
  const values = new Map<string, { value: string; point: T.Vector3 }>()
  const original = new WeakMap<T.MeshStandardMaterial, T.Color>()
  function configure(
    next: ViewStudy,
    meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[],
    getKey: (obj: T.Object3D) => string | null,
    selected: string | null,
  ) {
    state = next
    values.clear()
    const all = new T.Box3(),
      focus = new T.Box3()
    const cast = !!next.sun && next.sun[1] > 0
    const max = Math.max(0, ...Object.values(next.stress ?? {}).map((v) => v ?? 0))
    const toggled = renderer.shadowMap.enabled !== cast
    light.castShadow = cast
    renderer.shadowMap.enabled = cast
    for (const mesh of meshes) {
      const mat = mesh.material
      const key = next.stress || next.dimensions === 'selection' ? getKey(mesh) : null
      if (!original.has(mat)) original.set(mat, mat.color.clone())
      mat.color.copy(original.get(mat)!)
      if (next.stress && key && Object.hasOwn(next.stress, key)) {
        const value = next.stress[key]
        if (values.size < 50) {
          const box = new T.Box3().setFromObject(mesh)
          const point = box.getCenter(new T.Vector3())
          point.y = box.max.y
          values.set(key, {
            point,
            value:
              key.split('.').pop() +
              ' · ' +
              (value == null ? '—' : Number(value.toFixed(3)) + ' MPa'),
          })
        }
        if (value == null) mat.color.setHex(0x9caab5)
        else mat.color.setHex(0x30abbe).lerp(new T.Color(0xe44f21), max ? value / max : 0)
      }
      mesh.castShadow = cast && mat.opacity >= 0.8
      mesh.receiveShadow = cast
      if (toggled) mat.needsUpdate = true
      if (next.sun || next.dimensions !== 'off') {
        all.expandByObject(mesh)
        if (selected && key === selected) focus.expandByObject(mesh)
      }
    }
    bounds =
      next.dimensions === 'off' ? new T.Box3() : next.dimensions === 'selection' ? focus : all
    plane.visible = cast && !all.isEmpty()
    if (next.sun && !all.isEmpty()) {
      const center = all.getCenter(new T.Vector3())
      const span = Math.max(1, all.getSize(new T.Vector3()).length())
      light.target.position.copy(center)
      light.position.copy(center).addScaledVector(new T.Vector3(...next.sun), 2 * span)
      light.intensity = cast ? 2.5 : 0
      sky.intensity = cast ? 1.15 : 0.46
      const cam = light.shadow.camera
      Object.assign(cam, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 0.01,
        far: span * 5,
      })
      cam.updateProjectionMatrix()
      light.shadow.bias = -0.00015
      light.shadow.normalBias = span * 0.0003
      plane.position.set(center.x, all.min.y - 0.006, center.z)
      plane.scale.set(span * 8, span * 8, 1)
    } else {
      light.target.position.set(0, 0, 0)
      light.position.set(-5, 9, 4)
      light.intensity = 2.1
      sky.intensity = 1.8
    }
  }
  function project(p: T.Vector3) {
    const v = p.clone().project(camera)
    return [((1 + v.x) * canvas.clientWidth) / 2, ((1 - v.y) * canvas.clientHeight) / 2] as const
  }
  function frame() {
    const a = (state.north * Math.PI) / 180
    const [x, y] = project(new T.Vector3()),
      [nx, ny] = project(new T.Vector3(Math.sin(a), 0, -Math.cos(a)))
    compass.style.transform = 'rotate(' + Math.atan2(nx - x, y - ny) + 'rad)'
    svg.replaceChildren()
    for (const { point, value } of values.values()) {
      const [x, y] = project(point)
      const tag = document.createElementNS(ns, 'text')
      tag.setAttribute('x', String(x))
      tag.setAttribute('y', String(y - 10))
      tag.textContent = value
      svg.append(tag)
    }
    if (bounds.isEmpty()) return
    const { min: l, max: h } = bounds
    function measure(p: T.Vector3, q: T.Vector3, axis: string) {
      const [x1, y1] = project(p),
        [x2, y2] = project(q)
      const len = Math.hypot(x2 - x1, y2 - y1)
      if (len < 14 || p.distanceTo(q) < 0.0005) return
      const dx = -(y2 - y1) / len,
        dy = (x2 - x1) / len
      const [cx, cy] = project(bounds.getCenter(new T.Vector3()))
      const offset = ((cx - x1) * dx + (cy - y1) * dy > 0 ? -1 : 1) * 19
      const a = x1 + dx * offset,
        b = y1 + dy * offset,
        c = x2 + dx * offset,
        d = y2 + dy * offset
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', `M${x1} ${y1}L${a} ${b}L${c} ${d}L${x2} ${y2}`)
      const label = document.createElementNS(ns, 'text')
      label.setAttribute('x', String((a + c) / 2))
      label.setAttribute('y', String((b + d) / 2))
      label.textContent = axis + ' ' + Number(p.distanceTo(q).toFixed(3)) + ' m'
      svg.append(path, label)
    }
    // Pick a silhouette edge for each axis so dimensions stay outside the model.
    const [cx, cy] = project(bounds.getCenter(new T.Vector3()))
    for (const axis of ['x', 'y', 'z'] as const) {
      let best = -Infinity,
        from = l,
        to = h
      for (const x of [l.x, h.x])
        for (const y of [l.y, h.y])
          for (const z of [l.z, h.z]) {
            const p = new T.Vector3(x, y, z),
              q = p.clone()
            p[axis] = l[axis]
            q[axis] = h[axis]
            const [ax, ay] = project(p),
              [bx, by] = project(q)
            const sep =
              Math.abs((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) /
              Math.max(0.01, Math.hypot(ax - bx, ay - by))
            const score = sep + (axis === 'y' ? ax - cx : ay - cy) * 0.001
            if (score > best) {
              best = score
              from = p
              to = q
            }
          }
      measure(from, to, axis === 'y' ? 'Z' : axis === 'z' ? 'Y' : 'X')
    }
  }
  return {
    configure,
    frame,
    dispose() {
      plane.geometry.dispose()
      plane.material.dispose()
      light.shadow.dispose()
      container.remove()
    },
  }
}
