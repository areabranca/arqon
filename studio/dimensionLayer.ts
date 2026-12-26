import * as T from 'three'
import {
  checkDimension,
  type Anchor,
  type DimensionAnnotation,
  type Point3,
} from '../sdk/dimensions.js'
import type { AnnotationLayer } from '../web/view.js'
import { t } from '../web/locale'
export type Reading = ReturnType<typeof checkDimension> | null
export const formatMm = (mm: number) => (mm / 1000).toFixed(3) + ' m'
const xyz = (v: T.Vector3): Point3 => [v.x, -v.z, v.y]
const ns = 'http://www.w3.org/2000/svg'
const edges = new WeakMap<T.BufferGeometry, T.BufferAttribute>()
function features(g: T.BufferGeometry) {
  let line = edges.get(g)
  if (!line) {
    const geometry = new T.EdgesGeometry(g)
    line = geometry.getAttribute('position') as T.BufferAttribute
    edges.set(g, line)
    geometry.dispose()
  }
  return line
}
export function dimensionLayer(
  list: DimensionAnnotation[],
  first: Anchor | null,
  snap: boolean,
  active: boolean,
  choose: (a: Anchor) => void,
  report: (blocked: boolean, values: Reading[]) => void,
): AnnotationLayer {
  const svg = document.createElementNS(ns, 'svg')
  svg.classList.add('dimensions')
  let canvas: HTMLCanvasElement,
    camera: T.Camera,
    blocked = false
  let hover: Anchor | null = null
  const groups = new Map<string, T.Mesh[]>()
  const keys = new Map<T.Mesh, string>()
  const ray = new T.Raycaster()
  function point(a: Anchor) {
    const parts = groups.get(a.key),
      mesh = parts?.[a.part]
    if (blocked || !mesh || parts?.length !== a.parts || mesh.geometry.type !== a.geometry)
      return null
    const attr = mesh.geometry.getAttribute('position')
    if (attr.count !== a.vertices) return null
    const p = new T.Vector3()
    a.indices.forEach((v, i) =>
      p.addScaledVector(new T.Vector3().fromBufferAttribute(attr, v), a.weights[i]!),
    )
    return mesh.localToWorld(p)
  }
  function project(p: T.Vector3) {
    const q = p.clone().project(camera)
    return new T.Vector2(
      ((1 + q.x) * canvas.clientWidth) / 2,
      ((1 - q.y) * canvas.clientHeight) / 2,
    )
  }
  function hit(e: MouseEvent): Anchor | null {
    if (blocked) return null
    const rect = canvas.getBoundingClientRect(),
      pos = new T.Vector2(e.clientX - rect.left, e.clientY - rect.top)
    ray.setFromCamera(
      new T.Vector2((2 * pos.x) / rect.width - 1, 1 - (2 * pos.y) / rect.height),
      camera,
    )
    const h = ray.intersectObjects([...keys.keys()], false)[0]
    if (!h?.face) return null
    const mesh = h.object as T.Mesh,
      g = mesh.geometry,
      attr = g.getAttribute('position')
    const key = keys.get(mesh)!,
      parts = groups.get(key)!
    const { a, b, c } = h.face,
      vertex = (i: number) => new T.Vector3().fromBufferAttribute(attr, i)
    const bary = new T.Triangle(vertex(a), vertex(b), vertex(c)).getBarycoord(
      mesh.worldToLocal(h.point.clone()),
      new T.Vector3(),
    )
    if (!bary) return null
    bary.clampScalar(0, 1)
    bary.divideScalar(bary.x + bary.y + bary.z)
    const result: Anchor = {
      key,
      geometry: g.type,
      part: parts.indexOf(mesh),
      parts: parts.length,
      vertices: attr.count,
      indices: [a, b, c],
      weights: bary.toArray(),
      snap: 'surface',
    }
    if (!snap || e.shiftKey) return result
    // Only use the hit triangle's visible corners and true edges. Skip triangulation diagonals.
    let radius = 13
    function offer(i: number, j: number) {
      const p = vertex(i).lerp(vertex(j), 0.5)
      const distance = pos.distanceTo(project(mesh.localToWorld(p)))
      if (distance >= radius) return
      radius = distance
      result.indices = [i, j, j]
      result.weights = [0.5, 0.5, 0]
      result.snap = i === j ? 'vertex' : 'midpoint'
    }
    const lines = features(g)
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      offer(i, i)
      const p = vertex(i),
        q = vertex(j)
      for (let k = 0; k < lines.count; k += 2) {
        const r = new T.Vector3().fromBufferAttribute(lines, k),
          s = new T.Vector3().fromBufferAttribute(lines, k + 1)
        if ((p.equals(r) && q.equals(s)) || (q.equals(r) && p.equals(s))) {
          offer(i, j)
          break
        }
      }
    }
    return result
  }
  function node(tag: string, attrs: Record<string, string | number>, text?: string) {
    const el = document.createElementNS(ns, tag)
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value))
    if (text) el.textContent = text
    svg.append(el)
  }
  function dot(p: T.Vector2, color: string) {
    node('circle', { cx: p.x, cy: p.y, r: 4, fill: color })
  }
  function frame() {
    svg.replaceChildren()
    if (blocked) return
    function line(p: T.Vector3, q: T.Vector3, value: string, color: string) {
      const a = project(p),
        b = project(q)
      node('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: color })
      dot(a, color)
      dot(b, color)
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
      const rotation = angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle
      node(
        'text',
        { x, y: y - 10, transform: 'rotate(' + rotation + ' ' + x + ' ' + y + ')', fill: color },
        value,
      )
    }
    for (const d of list) {
      const a = point(d.from),
        b = point(d.to)
      if (!a || !b) continue
      const { mm, pass } = checkDimension(d, xyz(a), xyz(b))
      line(
        a,
        b,
        [
          d.label,
          d.axis === '3D' ? '' : d.axis,
          formatMm(mm),
          pass === null ? '' : pass ? '✓' : '!',
        ]
          .filter(Boolean)
          .join(' · '),
        pass === false ? '#b63c18' : '#005b60',
      )
    }
    const a = first && point(first),
      b = hover && point(hover)
    if (a) dot(project(a), '#006c85')
    if (hover && b) {
      const p = project(b)
      if (a) line(a, b, formatMm(Math.round(a.distanceTo(b) * 1000)), '#006c85')
      dot(p, '#c0500a')
      node(
        'text',
        { x: p.x, y: p.y + 23, fill: '#783309' },
        hover.snap === 'vertex'
          ? t('Vertex', 'Vértice')
          : hover.snap === 'midpoint'
            ? t('Midpoint', 'Ponto médio')
            : t('Surface', 'Superfície'),
      )
    }
  }
  function move(e: PointerEvent) {
    hover = e.buttons ? null : hit(e)
    frame()
  }
  function leave() {
    hover = null
    frame()
  }
  return {
    frame,
    update(el, cam, meshes, keyOf, stop) {
      canvas = el
      camera = cam
      blocked = stop
      hover = null
      if (!svg.parentNode) {
        canvas.parentElement!.append(svg)
        if (active) {
          canvas.addEventListener('pointermove', move)
          canvas.addEventListener('pointerleave', leave)
          canvas.classList.add('measuring')
        }
      }
      groups.clear()
      keys.clear()
      if (!blocked)
        for (const m of meshes) {
          if (!m.material.depthTest) continue
          const key = keyOf(m)
          if (!key) continue
          keys.set(m, key)
          if (!groups.has(key)) groups.set(key, [])
          groups.get(key)!.push(m)
        }
      report(
        blocked,
        list.map((d) => {
          const p = point(d.from),
            q = point(d.to)
          return p && q ? checkDimension(d, xyz(p), xyz(q)) : null
        }),
      )
    },
    pick(e) {
      if (!active) return false
      const a = hit(e)
      if (a) {
        const previous = first && point(first),
          next = point(a)
        if (next && (!first || (previous && previous.distanceTo(next) >= 0.0005))) choose(a)
      }
      return true
    },
    dispose() {
      svg.remove()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      canvas.classList.remove('measuring')
    },
  }
}
