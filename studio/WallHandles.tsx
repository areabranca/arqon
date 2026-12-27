import { ViewportHandles, type DirectProps } from './ViewportHandles'
import { useRef } from 'react'
import {
  editableDimensions,
  openingCenter,
  wallEndpoints,
  type ParametricEdit,
} from '../sdk/authoring.js'
import { wallAxis } from '../sdk/operation.js'
import type { Form } from '../sdk/model.js'
import { t } from '../web/locale'

type XY = [number, number]
type Handle = {
  endpoint?: 'start' | 'end'
  name: string
  point: XY
  move: (p: XY) => ParametricEdit
}
export function WallHandles({
  viewer,
  host,
  floor,
  source,
  id,
  wall,
  input,
  update,
}: DirectProps & {
  source: string
  id: string
  wall: Form
  input: ParametricEdit
  update: (v: ParametricEdit) => void
}) {
  const drag = useRef<((x: number, y: number) => ParametricEdit) | null>(null)
  const axis = wallAxis(wall),
    d = wall.detailing!
  const fields = editableDimensions(source, id)
  const handles: Handle[] = wallEndpoints(source, id).map(({ endpoint, x, y }) => ({
    endpoint,
    name: endpoint === 'start' ? t('Start', 'Início') : t('End', 'Fim'),
    point: [x / 1000, y / 1000],
    move: ([a, b]) => ({ endpoint, x: Math.round(a * 100) * 10, y: Math.round(b * 100) * 10 }),
  }))
  const at = (s: number): XY => {
    const distances = d.chainage!
    const i = distances.findIndex((v) => v >= s)
    if (i <= 0) return axis[i === 0 ? 0 : axis.length - 1]!
    const a = axis[i - 1]!,
      b = axis[i]!,
      k = (s - distances[i - 1]!) / (distances[i]! - distances[i - 1]!)
    return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]
  }
  if (d.chainage)
    for (const o of d.openings) {
      const field = o.id + '.at',
        offset = fields.find((f) => f.name === field)
      if (!offset) continue
      const mid = (d.chainage[o.start]! + d.chainage[o.end]!) / 2
      const point = at(mid)
      const half = openingCenter(wall, point) - offset.mm
      handles.push({
        name: o.id,
        point,
        move: (p) => ({ field, mm: Math.round((openingCenter(wall, p) - half) / 10) * 10 }),
      })
    }
  if (!handles.length) return null
  const points = [...axis, ...handles.map((h) => h.point)]
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const unit = Math.max(w / 210, h / 105, 0.001)
  // Compiled stations include jambs and bearings. Use the actual path corners
  // for segment lengths so a jamb never becomes the end of a dimension.
  const path = axis.filter(([x, y], i) => {
    const a = axis[i - 1],
      b = axis[i + 1]
    if (!a || !b) return true
    const u = x - a[0],
      v = y - a[1],
      s = b[0] - x,
      t = b[1] - y
    return Math.abs(u * t - v * s) > 1e-8 || u * s + v * t <= 0
  })
  for (const handle of handles)
    if (handle.endpoint) path[handle.endpoint === 'start' ? 0 : path.length - 1] = handle.point
  if ('endpoint' in input && Number.isFinite(input.x) && Number.isFinite(input.y))
    path[input.endpoint === 'start' ? 0 : path.length - 1] = [input.x / 1000, input.y / 1000]
  const live = handles.map((handle) => {
    let [a, b] = handle.point
    if (
      'endpoint' in input &&
      handle.endpoint === input.endpoint &&
      Number.isFinite(input.x) &&
      Number.isFinite(input.y)
    ) {
      a = input.x / 1000
      b = input.y / 1000
    }
    if (
      !handle.endpoint &&
      'field' in input &&
      input.field === handle.name + '.at' &&
      Number.isFinite(input.mm)
    ) {
      const start = fields.find((f) => f.name === input.field)!
      const o = d.openings.find((o) => o.id === handle.name)!
      ;[a, b] = at((d.chainage![o.start]! + d.chainage![o.end]!) / 2 + (input.mm - start.mm) / 1000)
    }
    return { ...handle, point: [a, b] as XY }
  })
  return (
    <div>
      <ViewportHandles
        viewer={viewer}
        host={host}
        floor={floor}
        id={id}
        path={path}
        input={input}
        handles={live}
        update={update}
      />
      <small>
        {t('Drag in view or diagram · 10 mm', 'Arraste na vista ou no esquema · 10 mm')}
      </small>
      <svg
        aria-label={t('Wall handles', 'Pontos da parede')}
        style={{
          width: '100%',
          display: 'block',
          background: '#edf5f3',
          touchAction: 'none',
          borderRadius: 8,
        }}
        viewBox="0 0 270 165"
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          update(drag.current(e.clientX, e.clientY))
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <polyline
          fill="none"
          stroke="#799998"
          strokeWidth="6"
          points={path
            .map(([a, b]) => [135 + (a - x - w / 2) / unit, 82 - (b - y - h / 2) / unit].join(','))
            .join(' ')}
        />
        {handles.map((handle, i) => {
          const [a, b] = live[i]!.point
          return (
            <g
              key={i}
              transform={
                'translate(' +
                (135 + (a - x - w / 2) / unit) +
                ' ' +
                (82 - (b - y - h / 2) / unit) +
                ')'
              }
            >
              <circle
                aria-label={handle.name}
                r="9"
                stroke="white"
                strokeWidth="2"
                fill="#087666"
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  const x0 = e.clientX,
                    y0 = e.clientY
                  const scale = unit / e.currentTarget.ownerSVGElement!.getScreenCTM()!.a
                  drag.current = (px, py) =>
                    handle.move([a + (px - x0) * scale, b - (py - y0) * scale])
                  e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
                }}
              />
              <text textAnchor="middle" y="-13" fontSize="10" fill="#224746">
                {handle.name}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
