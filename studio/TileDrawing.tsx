import { useId, useRef, type PointerEvent } from 'react'
import { t, locale } from '../web/locale'
import { tileAngle } from '../sdk/tile-angle.js'
import { tileEnds, type TileLayout, type TileRegion, type TileRect } from '../sdk/tile-layout.js'
import type { Room } from '../sdk/model.js'

/** Locate a numbered side on the same +Y-up plan used for the flooring. */
export function SideLocator({ room, edge }: { room: Room; edge: number }) {
  const ring = room.boundary
  const xs = ring.map((p) => p[0]),
    ys = ring.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.max(...ys)
  const w = Math.max(...xs) - x,
    h = y - Math.min(...ys)
  const points = ring.map(([a, b]) => [a - x, y - b].join(','))
  const size = Math.max(w, h) / 12
  return (
    <svg
      className="tile-side"
      role="img"
      aria-label={t('Selected wall on plan', 'Parede selecionada em planta')}
      viewBox={[-size, -size, w + size * 2, h + size * 2].join(' ')}
    >
      <polygon points={points.join(' ')} fill="white" stroke="#799193" strokeWidth={size / 2} />
      <polyline
        points={points[edge] + ' ' + points[(edge + 1) % points.length]}
        stroke="#09876d"
        strokeWidth={size * 1.6}
        strokeLinecap="round"
      />
    </svg>
  )
}

export const lengthLabel = (n: number) =>
  n.toLocaleString(locale() === 'pt' ? 'pt-PT' : 'en-GB', { maximumFractionDigits: 1 })
const W = 700,
  H = 468
const sizes = (r: TileRect) => ({
  x: r.left,
  y: r.bottom,
  width: r.right - r.left,
  height: r.top - r.bottom,
})

export function TileDrawing({
  layout: l,
  regions,
  move,
}: {
  layout: TileLayout
  regions: TileRegion[]
  move: (x: number, y: number) => void
}) {
  const grid = useId()
  const mask = useId()
  const outline = l.boundary?.map((point) => point.join(',')).join(' ')
  const ref = useRef<SVGGElement>(null)
  const { widthMm: w, heightMm: h, tileWidthMm: a, tileHeightMm: b, pattern: p } = l
  const s = Math.min((W - 158) / w, (H - 92) / h)
  const x = (W - w * s) / 2,
    y = (H + h * s) / 2
  const X = (n: number) => x + n * s,
    Y = (n: number) => y - n * s
  const gap = p.jointMm
  const { angle } = tileAngle(p.rotation)
  const tx = tileEnds(w, a, p.xMm, gap),
    ty = tileEnds(l.visibleHeightMm, b, p.yMm, gap)
  const pitchX = a + gap,
    pitchY = b + gap
  const pos = (e: PointerEvent<SVGSVGElement>) => {
    const transform = ref.current?.getScreenCTM()
    if (!transform) return
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse())
    move(
      Math.round(Math.min(w, Math.max(0, point.x))),
      Math.round(Math.min(h, Math.max(0, point.y))),
    )
  }
  // Physical pitch always includes the specified joint. Hairlines remain visible at overview scale.
  const dense = Math.min(pitchX, pitchY) * s < 3
  const joint = Math.max(gap, 1.3 / s)
  const visible = l.visibleHeightMm
  const markerX = X(p.xMm),
    markerY = Y(p.yMm)
  const border = '#405969'
  const top = (c: number, label: string) => (
    <g key={label + c} transform={`translate(${X(c)} ${Y(h)})`}>
      <path d="M0 -3v-12" stroke="#ae6324" />
      <text y={-21} fill="#95521e">
        {label}
      </text>
    </g>
  )
  const side = (c: number, label: string) => (
    <g key={label + c} transform={`translate(${X(w)} ${Y(c)})`}>
      <path d="M3 0h12" stroke="#ae6324" />
      <text x={21} y={4} fill="#95521e" textAnchor="start">
        {label}
      </text>
    </g>
  )
  return (
    <svg
      className="tile-elevation"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={t(
        'Layout with cut pieces and joints, in millimetres',
        'Paginação com recortes e juntas, em milímetros',
      )}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pos(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pos(e)
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          e.currentTarget.releasePointerCapture(e.pointerId)
      }}
      textAnchor="middle"
      fill={border}
      fontSize={13}
      fontWeight={600}
    >
      <defs>
        {outline && (
          <clipPath id={mask}>
            <polygon points={outline} />
          </clipPath>
        )}
        <pattern
          id={grid}
          width={pitchX}
          height={pitchY}
          x={p.xMm}
          y={p.yMm}
          patternTransform={`rotate(${angle} ${p.xMm} ${p.yMm})`}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M${a + gap / 2} 0v${pitchY} M0 ${b + gap / 2}h${pitchX}`}
            stroke="#516c71"
            strokeWidth={joint}
          />
          <path
            d={`M${-gap / 2} 0v${pitchY} M0 ${-gap / 2}h${pitchX}`}
            stroke="#516c71"
            strokeWidth={joint}
          />
        </pattern>
      </defs>
      <g transform={`translate(${x} ${y}) scale(${s} ${-s})`} ref={ref}>
        <g clipPath={outline ? `url(#${mask})` : undefined}>
          <rect width={w} height={h} fill="#516c71" />
          {regions.map((r, i) => {
            const fill = r.cut ? '#f7d8aa' : '#bde3d8'
            return r.polygon ? (
              <path
                key={i}
                d={r.polygon.map((ring) => 'M' + ring.join('L') + 'Z').join('')}
                fillRule="evenodd"
                fill={fill}
              />
            ) : (
              <rect key={i} {...sizes(r)} fill={fill} />
            )
          })}
          {!dense && <rect width={w} height={h} fill={`url(#${grid})`} />}
          {l.holes.map((o, i) => (
            <g key={i}>
              <rect {...sizes(o)} fill="#f7fafb" stroke={border} strokeWidth={1 / s} />
              {l.edge !== null && (
                <path
                  d={`M${o.left} ${o.bottom} L${o.right} ${o.top} M${o.left} ${o.top} L${o.right} ${o.bottom}`}
                  fill="none"
                  stroke="#adc2c8"
                  strokeWidth={1 / s}
                />
              )}
            </g>
          ))}
          {visible < h && (
            <g>
              <rect y={visible} width={w} height={h - visible} opacity=".68" fill="white" />
              <path
                d={`M0 ${visible}h${w}`}
                stroke="#2b4856"
                strokeWidth={1.5 / s}
                strokeDasharray={`${6 / s} ${4 / s}`}
              />
            </g>
          )}
        </g>
        {outline ? (
          <polygon points={outline} stroke={border} strokeWidth={1.6 / s} fill="none" />
        ) : (
          <rect width={w} height={h} stroke={border} strokeWidth={1.6 / s} fill="none" />
        )}
      </g>
      {l.edge !== null &&
        l.holes.map(
          (o, i) =>
            (o.right - o.left) * s > 54 &&
            (o.top - o.bottom) * s > 25 && (
              <text
                key={i}
                x={X((o.left + o.right) / 2)}
                y={Y((o.top + o.bottom) / 2) + 4}
                stroke="#f7fafb"
                strokeWidth={5}
                paintOrder="stroke"
              >
                {t('Opening', 'Vão')}
              </text>
            ),
        )}
      <path
        stroke="#81959d"
        d={`M${x} ${y + 12}v9m0 -4.5h${w * s}m0 -4.5v9 M${x - 12} ${y}h-9m4.5 0v${-h * s}m4.5 0h-9`}
      />
      <text x={W / 2} y={y + 35}>
        {lengthLabel(w)} mm
      </text>
      <text transform={`translate(${x - 25} ${H / 2}) rotate(-90)`}>{lengthLabel(h)} mm</text>
      {!angle &&
        !outline &&
        tx.first > 0 &&
        tx.first < a &&
        tx.first < w &&
        top(tx.first / 2, lengthLabel(tx.first))}
      {!angle &&
        !outline &&
        tx.last > 0 &&
        tx.last < a &&
        tx.last < w &&
        (w - (tx.last + tx.first) / 2) * s > 50 &&
        top(w - tx.last / 2, lengthLabel(tx.last))}
      {!angle &&
        !outline &&
        ty.first > 0 &&
        ty.first < b &&
        ty.first < visible &&
        side(ty.first / 2, lengthLabel(ty.first))}
      {!angle &&
        !outline &&
        ty.last > 0 &&
        ty.last < b &&
        ty.last < visible &&
        (visible - (ty.last + ty.first) / 2) * s > 18 &&
        side(visible - ty.last / 2, lengthLabel(ty.last))}
      <g transform={`translate(${markerX} ${markerY})`} stroke="white" strokeWidth={2}>
        <circle r={9} fill="#0969cd" />
        <path d="M-5 0h10 M0 -5v10" />
      </g>
      {dense && (
        <text x={W / 2} y={16} fontSize={11}>
          {t('Joints hidden at this scale', 'Juntas ocultas a esta escala')}
        </text>
      )}
    </svg>
  )
}
