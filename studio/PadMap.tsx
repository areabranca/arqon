import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { grading, terrainMesh } from '../sdk/terrain-grid'
import { padRing, padDiagonals, type XY } from '../sdk/pad-geometry'
import type { Room, TerrainGrid } from '../sdk/model'
import { insertPoint, movePoint, zAt, type Draft } from './pad-draft'
import { t } from '../web/locale'
import { Hand, Maximize, Minus, Plus } from 'lucide-react'

const coords = ([x, y]: number[]) => x + ',' + -y!
const path = (p: number[][]) => 'M' + p.map(coords).join(' ') + 'Z'
function surveyDrawing(grid: TerrainGrid) {
  const mesh = terrainMesh(grid, 'existing')
  const pts = mesh.vertices.map(([x, y]): XY => [x * 1000, y * 1000])
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const lines = (indices: number[][]) =>
    indices.map((ids) => 'M' + ids.map((i) => coords(pts[i]!)).join(' ')).join('')
  return {
    x,
    y,
    w,
    h,
    triangles: mesh.faces.map((f) => path(f.map((i) => pts[i]!))).join(''),
    contours: lines(grid.tin?.contours ?? []),
    breaklines: lines(grid.tin?.breaklines ?? []),
  }
}
export function ChangePaths({ grid }: { grid: TerrainGrid }) {
  const paths = useMemo(() => {
    const study = grading(grid)
    const paths = {
      cut: '',
      fill: '',
      walls: '',
      footing: '',
      drains: [] as { p: number[]; q: number[]; fall: number }[],
    }
    if (study)
      study.mesh.faces.forEach((face, i) => {
        const type = study.changes[i]
        if (type === 'cut' || type === 'fill')
          paths[type] += path(
            face.map((k) => study.mesh.vertices[k]!.slice(0, 2).map((n) => n * 1000)),
          )
      })
    for (const pad of study?.pads ?? [])
      for (const w of pad.walls) {
        const q = w.construction
        if (q?.drainStartM && q.drainEndM && w.drain)
          paths.drains.push({
            p: q.drainStartM.map((n) => n * 1000),
            q: q.drainEndM.map((n) => n * 1000),
            fall: w.drain.fall,
          })
        for (const role of ['walls', 'footing'] as const)
          for (const piece of role === 'walls' ? w.pieces : w.layers.footing)
            for (const face of piece.faces) {
              const pts = face.map((k) => piece.vertices[k]!)
              const a = pts[0]!,
                b = pts[1]!,
                c = pts[2]!
              if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0)
                paths[role] += path(pts.map(([x, y]) => [x * 1000, y * 1000]))
            }
      }
    return paths
  }, [grid])
  return (
    <g opacity={0.62}>
      <path d={paths.cut} fill="#e79950" />
      <path d={paths.fill} fill="#58bfaa" />
      <path data-footing-footprints d={paths.footing} fill="#6589aa" />
      <path data-wall-footprints d={paths.walls} fill="#503c36" />
      {paths.drains.map(({ p, q, fall }, i) => {
        const angle = Math.atan2(p[1]! - q[1]!, q[0]! - p[0]!) + (fall < 0 ? Math.PI : 0)
        return (
          <g key={i} data-wall-drain>
            <path
              d={'M' + coords(p) + 'L' + coords(q)}
              stroke="#0068d4"
              vectorEffect="non-scaling-stroke"
              strokeWidth="2.5"
            />
            {!!fall && (
              <path
                d="M-125 -95 L135 0 L-125 95 Z"
                transform={
                  'translate(' +
                  (p[0]! + q[0]!) / 2 +
                  ' ' +
                  -(p[1]! + q[1]!) / 2 +
                  ') rotate(' +
                  (angle * 180) / Math.PI +
                  ')'
                }
                fill="#0058b0"
              />
            )}
          </g>
        )
      })}
    </g>
  )
}
export function PadMap({
  grid,
  rooms,
  draft,
  index,
  select,
  change,
  preview,
  original,
}: {
  grid: TerrainGrid
  rooms: Room[]
  draft: Draft
  index: number
  select: (i: number) => void
  change: (d: Draft, i: number) => void
  preview: TerrainGrid | undefined
  original: string
}) {
  const drawing = useMemo(() => surveyDrawing(grid), [grid])
  const { x, y, w, h } = drawing
  const svg = useRef<SVGSVGElement>(null)
  const [hand, setHand] = useState(false)
  const pan = useRef<{ pointer: number; x: number; y: number; center: XY } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [center, focus] = useState<XY>([x + w / 2, y + h / 2])
  const [snap, setSnap] = useState(100)
  const [cursor, locate] = useState<XY>()
  const [drag, setDrag] = useState<{
    i: number
    draft: Draft
    start: XY
    pointer: number
    insert: boolean
  }>()
  const [size, resize] = useState<XY>([700, 500])
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width && entry.contentRect.height)
        resize([entry.contentRect.width, entry.contentRect.height])
    })
    observer.observe(svg.current!)
    return () => observer.disconnect()
  }, [])
  const u = Math.max(w / Math.max(1, size[0] - 90), h / Math.max(1, size[1] - 85)) / zoom
  const vw = size[0] * u,
    vh = size[1] * u
  const tile = Math.pow(10, Math.floor(Math.log10(u * 65)))
  const step = tile * ([1, 2, 5, 10].find((n) => n * tile >= u * 48) ?? 10)
  const active = drag?.draft ?? draft
  const { points, closed } = active
  const diagonals = active.levels && closed && points.length >= 3 ? padDiagonals(points) : []
  const current = points[index]
  function position(e: PointerEvent): XY {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    )
    return [Math.round(p.x / snap) * snap, Math.round(-p.y / snap) * snap]
  }
  function start(e: PointerEvent, i: number, insert = false) {
    e.stopPropagation()
    if (!closed && i === 0 && points.length >= 3) {
      change({ ...draft, closed: true }, 0)
      return
    }
    svg.current!.setPointerCapture(e.pointerId)
    if (!insert) select(i)
    const xy = position(e)
    setDrag({
      i,
      draft: insert ? insertPoint(draft, i, xy) : draft,
      start: xy,
      pointer: e.pointerId,
      insert,
    })
  }
  function move(e: PointerEvent) {
    const start = pan.current
    if (start && start.pointer === e.pointerId) {
      focus([
        start.center[0] - (e.clientX - start.x) * u,
        start.center[1] + (e.clientY - start.y) * u,
      ])
      return
    }
    const xy = position(e)
    locate(xy)
    if (drag && e.pointerId === drag.pointer) {
      if (!drag.insert && xy[0] === drag.start[0] && xy[1] === drag.start[1])
        setDrag({ ...drag, draft })
      else setDrag({ ...drag, draft: movePoint(drag.draft, drag.i, xy) })
    }
  }
  function magnify(factor: number) {
    const value = Math.min(16, Math.max(1, zoom * factor))
    focus(value === 1 ? [x + w / 2, y + h / 2] : hand ? center : (current ?? center))
    if (value === 1) setHand(false)
    setZoom(value)
  }
  const extent = [center[0] - vw / 2, -center[1] - vh / 2, vw, vh].join(' ')
  return (
    <div className="pd-map">
      <nav>
        <button type="button" aria-label={t('Zoom in', 'Ampliar')} onClick={() => magnify(1.6)}>
          <Plus />
        </button>
        <button
          type="button"
          aria-label={t('Zoom out', 'Reduzir')}
          onClick={() => magnify(1 / 1.6)}
        >
          <Minus />
        </button>
        <button
          type="button"
          aria-label={t('Fit survey', 'Enquadrar levantamento')}
          onClick={() => magnify(0)}
        >
          <Maximize />
        </button>
        <button
          type="button"
          aria-label={t('Pan', 'Deslocar planta')}
          aria-pressed={hand}
          onClick={() => setHand(!hand)}
        >
          <Hand />
        </button>
        <label>
          {t('Snap', 'Passo')}{' '}
          <select value={snap} onChange={(e) => setSnap(+e.target.value)}>
            {[1, 10, 50, 100, 250, 500, 1000].map((n) => (
              <option key={n} value={n}>
                {n < 1000 ? n + ' mm' : '1 m'}
              </option>
            ))}
          </select>
        </label>
      </nav>
      <svg
        ref={svg}
        aria-label={t('Draw pad boundary on the survey', 'Desenhar limite no levantamento')}
        viewBox={extent}
        data-pad-map
        data-closed={closed}
        data-pan={hand}
        onPointerDownCapture={(e) => {
          if (!hand && e.button !== 1) return
          e.stopPropagation()
          svg.current!.setPointerCapture(e.pointerId)
          pan.current = { x: e.clientX, y: e.clientY, center, pointer: e.pointerId }
        }}
        onPointerDown={(e) => {
          if (e.button === 0 && !closed && !drag && points.length < 64)
            change(insertPoint(draft, points.length, position(e)), points.length)
        }}
        onPointerMove={move}
        onPointerLeave={() => locate(undefined)}
        onPointerCancel={() => {
          pan.current = null
          setDrag(undefined)
        }}
        onPointerUp={(e) => {
          pan.current = null
          if (drag?.pointer === e.pointerId) {
            if (drag.draft !== draft) change(drag.draft, drag.i)
            setDrag(undefined)
          }
        }}
      >
        <defs>
          <pattern id="pad-grid" width={step} height={step} patternUnits="userSpaceOnUse">
            <path
              d={'M0 ' + step + 'V0H' + step}
              fill="none"
              stroke="#bfd3d1"
              strokeWidth={u * 1.3}
            />
          </pattern>
        </defs>
        <g pointerEvents="none">
          <path d={drawing.triangles} fill="#fff" stroke="#c4d7d2" strokeWidth={u} />
          <rect
            x={center[0] - vw / 2}
            y={-center[1] - vh / 2}
            width={vw}
            height={vh}
            fill="url(#pad-grid)"
          />
          {preview && !drag && <ChangePaths grid={preview} />}
          {rooms.map((r) => (
            <path
              key={r.name}
              d={path(r.boundary.map(([a, b]) => [a * 1000, b * 1000]))}
              fill="#647584"
              fillOpacity={0.055}
              stroke="#50647a"
              strokeDasharray={u * 6 + ' ' + u * 4}
              strokeWidth={1.4 * u}
            />
          ))}
          <path d={drawing.contours} stroke="#71aab4" strokeWidth={u * 1.45} fill="none" />
          <path d={drawing.breaklines} stroke="#be8966" strokeWidth={u * 1.6} fill="none" />
          {grid.pads
            ?.filter((p) => p.id !== original)
            .map((p) => (
              <path
                key={p.id}
                d={path(padRing(p))}
                stroke="#687978"
                fill="#809e94"
                fillOpacity={0.25}
                strokeWidth={u * 2}
              />
            ))}
          {closed && <path d={path(points)} fill="#008872" fillOpacity={0.09} />}
          {diagonals.map(([a, b]) => (
            <path
              key={a + '-' + b}
              data-pad-diagonal
              d={'M' + coords(points[a]!) + 'L' + coords(points[b]!)}
              stroke="#326565"
              strokeWidth={u * 1.6}
              strokeDasharray={u * 5 + ' ' + u * 4}
            />
          ))}
          {!closed && points.length > 0 && cursor && (
            <polyline
              points={[points.at(-1)!, cursor, ...(points.length >= 2 ? [points[0]!] : [])]
                .map(coords)
                .join(' ')}
              fill="none"
              stroke="#288477"
              strokeWidth={u * 1.5}
              strokeDasharray={u * 5 + ' ' + u * 5}
            />
          )}
        </g>
        {points.map(([a, b], i) => {
          if (!closed && i === points.length - 1) return null
          const [c, d] = points[(i + 1) % points.length]!
          const line = { x1: a, y1: -b, x2: c, y2: -d }
          return (
            <g
              key={i}
              onPointerDown={(e) => {
                if (closed) {
                  e.stopPropagation()
                  select(i)
                }
              }}
            >
              <line
                {...line}
                stroke={
                  i === index
                    ? '#d95d13'
                    : active.edges[i]?.kind === 'wall'
                      ? '#503c36'
                      : active.edges[i]?.kind === 'slope'
                        ? '#375fba'
                        : '#005e56'
                }
                strokeWidth={u * (active.edges[i]?.kind === 'wall' ? 6 : i === index ? 4 : 2.5)}
              />
              <line
                {...line}
                stroke="transparent"
                strokeWidth={u * 18}
                data-pad-edge={i}
                style={{ cursor: 'pointer' }}
              />
              {closed && points.length < 64 && Math.hypot(c - a, d - b) > 44 * u && (
                <g
                  transform={'translate(' + (a + c) / 2 + ' ' + -(b + d) / 2 + ') scale(' + u + ')'}
                  style={{ cursor: 'copy' }}
                  onPointerDown={(e) => start(e, i + 1, true)}
                  data-pad-insert={i}
                >
                  <circle r="8" fill="white" stroke="#50736c" />
                  <path d="M-4 0H4M0 -4V4" stroke="#145f53" strokeWidth="1.5" />
                </g>
              )}
            </g>
          )
        })}
        {points.map(([a, b], i) => (
          <g
            key={i}
            data-pad-vertex={i}
            transform={'translate(' + a + ' ' + -b + ') scale(' + u + ')'}
            style={{ cursor: !closed && i === 0 ? 'pointer' : 'grab' }}
            onPointerDown={(e) => start(e, i)}
          >
            <circle r="14" fill="transparent" />
            <circle
              r="10"
              stroke="white"
              strokeWidth="2"
              fill={i === index ? '#cc500b' : '#075d54'}
            />
            <text y="3.5" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="bold">
              {i + 1}
            </text>
            {(size[0] > 520 || i === index) && (
              <text
                y={
                  points.some(([x, y]) => Math.abs(x - a) < 48 * u && y > b && y - b < 34 * u)
                    ? 27
                    : -16
                }
                textAnchor="middle"
                pointerEvents="none"
                fill="#183c42"
                stroke="#fff"
                strokeWidth="3"
                paintOrder="stroke"
                fontSize="12"
                fontWeight="600"
              >
                {((grid.datum + zAt(active, points[i]!)) / 1000).toLocaleString(
                  t('en-GB', 'pt-PT'),
                  {
                    minimumFractionDigits: 3,
                    maximumFractionDigits: 3,
                  },
                )}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="pd-coords">
        <b>
          {t('Grid', 'Grelha')} {step / 1000} m
        </b>
        <span>
          {cursor
            ? 'X ' + (cursor[0] / 1000).toFixed(3) + ' · Y ' + (cursor[1] / 1000).toFixed(3) + ' m'
            : 'X →  Y ↑'}
        </span>
      </div>
    </div>
  )
}
