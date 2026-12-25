import { t } from '../web/locale'
import type { Wall } from '../sdk/model.js'
import type { IFCWallCandidate } from '../sdk/selective.js'

type Axis = Pick<IFCWallCandidate, 'start' | 'end'>
export function Placement({ before, after }: { before: Axis[]; after: Axis[] }) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  function path(walls: Axis[]) {
    return walls
      .map((w) => {
        for (const p of [w.start, w.end]) {
          minX = Math.min(minX, p[0]!)
          minY = Math.min(minY, p[1]!)
          maxX = Math.max(maxX, p[0]!)
          maxY = Math.max(maxY, p[1]!)
        }
        return 'M' + w.start.join(' ') + 'L' + w.end.join(' ')
      })
      .join(' ')
  }
  const previous = path(before),
    incoming = path(after)
  if (!previous && !incoming) return null
  const margin = Math.max(maxX - minX, maxY - minY) * 0.05 + 10
  return (
    <figure className="ifc-preview">
      <figcaption>
        {t(
          'Wall axes · grey before / teal incoming',
          'Eixos de paredes · anterior a cinzento / novo a verde',
        )}
      </figcaption>
      <svg
        viewBox={[
          minX - margin,
          -maxY - margin,
          maxX - minX + margin * 2,
          maxY - minY + margin * 2,
        ].join(' ')}
        height="132"
        width="100%"
        aria-label={t('Alignment preview', 'Pré-visualização do alinhamento')}
      >
        <g transform="scale(1 -1)" fill="none">
          <path d={previous} stroke="#8794a2" vectorEffect="non-scaling-stroke" strokeWidth="4" />
          <path d={incoming} stroke="#007b69" vectorEffect="non-scaling-stroke" strokeWidth="1.5" />
        </g>
      </svg>
    </figure>
  )
}

export function HostPreview({ wall, next }: { wall: Wall; next: IFCWallCandidate }) {
  const length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]) * 1000
  const width = Math.hypot(next.start[0]! - next.end[0]!, next.start[1]! - next.end[1]!)
  const base = (wall.baseOffset ?? 0) * 1000,
    height = wall.height * 1000
  const top = Math.max(base + height, next.base + next.height)
  const H = top - Math.min(base, next.base)
  const cuts = wall.openings.map((o) => ({
    offset: o.offset * 1000,
    width: o.width * 1000,
    height: o.height * 1000,
    sill: o.sill * 1000,
  }))
  return (
    <div className="ifc-pair">
      {[
        {
          label: t('Local', 'Local'),
          length,
          base,
          height,
          cuts,
          color: '#65758c',
          volume: wall.netArea * wall.thickness,
        },
        { label: 'IFC', length: width, ...next, color: '#007b69' },
      ].map((v) => (
        <div key={v.label}>
          <b>
            {v.label} · {v.volume.toFixed(5)} m³
          </b>
          <svg
            width="100%"
            height="98"
            viewBox={[-10, -10, Math.max(length, width) + 20, H + 20].join(' ')}
          >
            <rect width={v.length} height={v.height} y={top - v.base - v.height} fill={v.color} />
            {v.cuts.map((o, i) => (
              <rect
                key={i}
                x={o.offset}
                y={top - v.base - o.height - o.sill}
                width={o.width}
                height={o.height}
                fill="white"
              />
            ))}
          </svg>
          {v.cuts.map((o) => Math.round(o.width) + ' × ' + Math.round(o.height) + ' mm').join(', ')}
        </div>
      ))}
    </div>
  )
}
