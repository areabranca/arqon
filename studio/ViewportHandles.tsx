import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Projection, ViewerHandle } from '../web/view.js'
import type { Floor } from '../sdk/model.js'
import type { ParametricEdit } from '../sdk/authoring.js'
import { wallAxis } from '../sdk/operation.js'
import { point, delta, snapWall } from './handles'
import { t } from '../web/locale'
type XY = [number, number]
type Grip = { name: string; point: XY; endpoint?: 'start' | 'end'; move: (p: XY) => ParametricEdit }
export type DirectProps = {
  viewer: RefObject<ViewerHandle | null>
  host: RefObject<HTMLDivElement | null>
  floor: Floor
}
type Props = DirectProps & {
  id: string
  handles: Grip[]
  path: XY[]
  update: (edit: ParametricEdit) => void
  input: ParametricEdit
}
export function ViewportHandles({ viewer, host, floor, id, handles, path, input, update }: Props) {
  const [plane, setPlane] = useState<Projection | null>(null)
  const [label, setLabel] = useState('')
  const drag = useRef<{
    plane: Projection
    pointer: number
    x: number
    y: number
    grip: Grip
    before: ParametricEdit
  } | null>(null)
  useEffect(
    () => viewer.current?.observeFloor(floor.name, setPlane, Math.min(1.2, floor.height * 0.7)),
    [floor.name, floor.height, viewer],
  )
  const stage = host.current?.querySelector('.stage')
  if (!stage || !plane || !delta(plane, { x: 1, y: 1 })) return null
  const paths: XY[][] = [...floor.walls.map((w) => [w.from, w.to])]
  for (const g of floor.forms ?? []) {
    if (g.role !== 'wall' || floor.name + '.' + g.id === id) continue
    if (g.detailing) paths.push(wallAxis(g))
    else if (g.plane === 'xy') paths.push([...g.boundary, g.boundary[0]!])
  }
  const names: Record<string, string> = {
    vertex: t('Vertex', 'Vértice'),
    wall: t('Wall', 'Parede'),
    axis: t('Alignment', 'Alinhamento'),
    grid: t('Grid', 'Grelha'),
  }
  function cancel() {
    if (drag.current) update(drag.current.before)
    drag.current = null
    setLabel('')
  }
  const projected = path.map(([a, b]) => point(plane, a, b))
  return createPortal(
    <div className="overlay direct-wall">
      <svg width="100%" height="100%">
        <polyline
          fill="none"
          stroke="#087666"
          strokeDasharray="6 4"
          strokeWidth="2"
          points={projected.map((p) => p.x + ',' + p.y).join(' ')}
        />
      </svg>
      {handles.map((h, i) => {
        const p = point(plane, ...h.point)
        return (
          <button
            type="button"
            className="grip"
            key={i}
            style={{ left: p.x, top: p.y }}
            aria-label={t('Move ', 'Mover ') + h.name}
            title={h.name}
            onPointerDown={(e) => {
              if (e.button !== 0 || drag.current) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {
                plane,
                pointer: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                grip: h,
                before: input,
              }
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || d.pointer !== e.pointerId) return
              const offset = delta(d.plane, { x: e.clientX - d.x, y: e.clientY - d.y })
              if (!offset) return
              const raw: XY = [d.grip.point[0] + offset.x, d.grip.point[1] + offset.y]
              if (d.grip.endpoint) {
                const snap = snapWall(d.plane, raw, paths, e.altKey ? 0 : 9)
                const step = e.shiftKey || snap.mode !== 'grid' ? 1 : 10
                const x = Math.round((snap.xy[0] * 1000) / step) * step,
                  y = Math.round((snap.xy[1] * 1000) / step) * step
                const neighbor = d.grip.endpoint === 'start' ? path[1]! : path[path.length - 2]!
                const length = Math.round(
                  Math.hypot(x - neighbor[0] * 1000, y - neighbor[1] * 1000),
                )
                setLabel(names[snap.mode] + ' · X ' + x + ' · Y ' + y + ' · L ' + length + ' mm')
                update({ endpoint: d.grip.endpoint, x, y })
              } else {
                const edit = d.grip.move(raw)
                if ('field' in edit)
                  setLabel(d.grip.name + ' · ' + t('Offset', 'Distância') + ' ' + edit.mm + ' mm')
                update(edit)
              }
            }}
            onPointerUp={(e) => {
              if (drag.current?.pointer === e.pointerId) {
                drag.current = null
                setLabel('')
              }
            }}
            onKeyDown={(e) => {
              const dir: Record<string, XY> = {
                ArrowRight: [1, 0],
                ArrowLeft: [-1, 0],
                ArrowUp: [0, 1],
                ArrowDown: [0, -1],
              }
              const n = dir[e.key]
              if (!n) return
              e.preventDefault()
              update(h.move([h.point[0] + n[0] * 0.01, h.point[1] + n[1] * 0.01]))
            }}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
          >
            {h.endpoint ? '✥' : '↔'}
          </button>
        )
      })}
      {label && <output>{label}</output>}
    </div>,
    stage,
  )
}
