import { useState } from 'react'
import { t } from '../web/locale'
import type { terrainReview } from '../sdk/terrain'
import type { XY } from '../sdk/pad-geometry'

type Wall = NonNullable<ReturnType<typeof terrainReview>>['pads'][number]['walls'][number]
const fmt = (n: number) => n.toLocaleString(t('en-GB', 'pt-PT'), { maximumFractionDigits: 3 })
export function WallProfile({
  wall,
  start,
  end,
  change,
}: {
  wall: Wall | undefined
  start: number
  end: number
  change: (heights: XY) => void
}) {
  const [drag, setDrag] = useState<{ k: 0 | 1; mm: number; startY: number; origin: number }>()
  if (!wall?.profile.length) return <div className="pd-profile" />
  const pts = wall.profile,
    first = pts[0]!,
    last = pts.at(-1)!
  let low = Infinity,
    high = -Infinity
  for (const p of pts) {
    low = Math.min(low, p.bottomM)
    high = Math.max(high, p.topM)
  }
  const extent = Math.max(0.25, high - low)
  const y = (z: number) => 90 - (76 * (z - low)) / extent
  const x = (s: number) => (s / last.distanceM) * 600
  const line = (key: 'topM' | 'insideM' | 'outsideM' | 'bottomM') =>
    pts.map((p) => x(p.distanceM) + ',' + y(p[key]))
  const heights: XY = wall.heights ? [...wall.heights] : [0, 0]
  if (drag) heights[drag.k] = drag.mm
  const handle = (k: 0 | 1) => {
    const p = k ? last : first
    const moved = drag?.k === k && drag.mm !== (wall.heights?.[k] ?? 0)
    const h = moved ? drag.mm / 1000 : p.topM - p.bottomM
    const cy = Math.max(3, Math.min(97, y(p.bottomM + h)))
    return (
      <g transform={'translate(' + (k ? 600 : 0) + ' ' + cy + ')'}>
        <circle r="8" fill="#087460" stroke="#fff" strokeWidth="2" />
        <circle
          data-wall-handle={k}
          r="16"
          fill="transparent"
          style={{ cursor: 'ns-resize', touchAction: 'none' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            setDrag({
              k,
              mm: heights[k],
              origin: Math.round((p.topM - p.bottomM) * 1000),
              startY: e.clientY,
            })
          }}
          onPointerMove={(e) => {
            if (drag?.k !== k || !e.currentTarget.hasPointerCapture(e.pointerId)) return
            const dy =
              ((drag.startY - e.clientY) * 100) /
              e.currentTarget.ownerSVGElement!.getBoundingClientRect().height
            setDrag({
              ...drag,
              mm: Math.max(0, Math.round((drag.origin + (dy * extent * 1000) / 76) / 10) * 10),
            })
          }}
          onPointerCancel={() => setDrag(undefined)}
          onPointerUp={() => {
            if (moved) change(heights)
            setDrag(undefined)
          }}
        >
          <title>{t('Drag to set minimum height', 'Arraste para definir a altura mínima')}</title>
        </circle>
      </g>
    )
  }
  return (
    <section className="pd-profile" data-wall-profile>
      <div>
        <strong>
          {t('Wall profile', 'Perfil do muro')} · V{start} → V{end}
        </strong>
        <span>
          {t('Max.', 'Máx.')} {fmt(wall.maxHeightM)} m · {fmt(wall.volumeM3)} m³
        </span>
      </div>
      <svg
        viewBox="-16 0 632 100"
        preserveAspectRatio="none"
        aria-label={t('Wall in elevation', 'Alçado do muro')}
      >
        <polygon
          points={[...line('topM'), ...line('bottomM').reverse()].join(' ')}
          fill="#d2dfdb"
        />
        <polyline points={line('topM').join(' ')} fill="none" stroke="#334945" strokeWidth="2.5" />
        <polyline
          points={line('outsideM').join(' ')}
          fill="none"
          stroke="#aa612f"
          strokeWidth="2"
          strokeDasharray="6 3"
        />
        <polyline points={line('insideM').join(' ')} fill="none" stroke="#007965" strokeWidth="2" />
        {drag && (
          <polyline
            points={pts
              .map((p) => {
                const f = p.distanceM / last.distanceM
                return (
                  x(p.distanceM) +
                  ',' +
                  y(p.bottomM + ((1 - f) * heights[0] + f * heights[1]) / 1000)
                )
              })
              .join(' ')}
            fill="none"
            stroke="#087460"
            strokeDasharray="3 3"
            strokeWidth="2"
          />
        )}
        {handle(0)}
        {handle(1)}
      </svg>
      <div>
        <b>
          V{start} · {fmt(drag?.k === 0 ? drag.mm / 1000 : first.topM - first.bottomM)} m
        </b>
        <span className="pd-profile-key">
          {t('Pad', 'Plataforma')} · <span>{t('Outside', 'Exterior')}</span>
        </span>
        <b>
          V{end} · {fmt(drag?.k === 1 ? drag.mm / 1000 : last.topM - last.bottomM)} m
        </b>
      </div>
    </section>
  )
}
