import { useState } from 'react'
import { t } from '../web/locale'
import type { Model, RouteMode, ServiceRoute } from '../sdk/model'
import type { stormwater } from '../sdk/stormwater'
type Network = ReturnType<typeof stormwater>[number]
export const modes: Record<RouteMode, string> = {
  unspecified: t('Unspecified', 'Por definir'),
  embedded: t('Embedded', 'Embutido'),
  shaft: t('Service shaft', 'Courette'),
  external: t('External', 'Exterior'),
  buried: t('Buried', 'Enterrado'),
}
const colors = {
  unspecified: '#667c88',
  embedded: '#774fb0',
  shaft: '#007e72',
  external: '#1477ac',
  buried: '#826447',
}
const warnings = {
  wallFit: t('Check wall thickness and alignment', 'Verificar espessura e alinhamento na parede'),
  hostExtent: t('Outside wall height', 'Fora da altura da parede'),
  shaftFit: t('Outside shaft clearance', 'Sem folga na courette'),
  shaftAccess: t('Access not declared', 'Acesso por declarar'),
  structure: t('Check beam or column', 'Verificar viga ou pilar'),
  opening: t('Opening conflict', 'Interferência com vão'),
  wallCrossing: t('Check wall penetration', 'Rever atravessamento da parede'),
  slabCrossing: t('Check slab penetration', 'Rever atravessamento da laje'),
  inside: t(
    'Exterior run intersects room bounds',
    'Troço exterior interceta limites do compartimento',
  ),
  cover: t('Check cover against local zero', 'Rever recobrimento face à cota zero'),
}
export function RouteFields({ model, run }: { model: Model; run: ServiceRoute }) {
  const [mode, set] = useState(run.mode)
  const hosts =
    mode === 'embedded'
      ? model.floors.flatMap((f) => f.walls.map((w) => f.name + '/' + w.id))
      : mode === 'shaft'
        ? model.routingMm!.shafts.map((s) => s.id)
        : null
  return (
    <>
      <label>
        {t('Installation', 'Instalação')}
        <select
          id="route-mode"
          name="mount"
          value={mode}
          onChange={(e) => set(e.target.value as RouteMode)}
        >
          {(Object.keys(modes) as RouteMode[]).map((k) => (
            <option key={k} value={k}>
              {modes[k]}
            </option>
          ))}
        </select>
      </label>
      {hosts && (
        <label>
          {t('Host', 'Suporte')}
          <select
            name="host"
            required
            key={mode}
            defaultValue={mode === run.mode ? (run.host ?? '') : ''}
          >
            <option value="">{t('Select', 'Selecionar')}</option>
            {hosts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        {t('Clearance', 'Folga')} · mm
        <input name="clearance" type="number" min="0" required defaultValue={run.clearance} />
      </label>
    </>
  )
}
export function RouteReview({
  model,
  n,
  from,
  select,
}: {
  model: Model
  n: Network
  from: string
  select: (s: string) => void
}) {
  const [axis, set] = useState(1)
  const pipe = n.pipes.find((p) => p.from === from)
  const points = n.pipes.flatMap((p) => [p.start, p.end])
  if (!points.length) return null
  const first = axis === 0 ? 1 : 0
  const second = axis === 0 ? 2 : axis
  const xs = points.map((p) => p[first]),
    ys = points.map((p) => p[second]!)
  const x = Math.min(...xs),
    y = Math.max(...ys)
  const scale = Math.min(
    250 / Math.max(1, Math.max(...xs) - x),
    150 / Math.max(1, y - Math.min(...ys)),
  )
  const X = (a: number[]) => 15 + (a[first]! - x) * scale,
    Y = (a: number[]) => 14 + (y - a[second]!) * scale
  const run = pipe?.installation
  const floor = model.floors.find((f) => f.name === n.floor)
  const count = n.pipes.filter((p) => p.installation?.findings.length).length
  return (
    <div className="routeReview">
      <label>
        {t('Network projection', 'Projeção da rede')}
        <select id="route-axis" value={axis} onChange={(e) => set(+e.target.value)}>
          <option value="1">{t('Plan', 'Planta')} · XY</option>
          <option value="2">{t('Elevation', 'Alçado')} · XZ</option>
          <option value="0">{t('Side', 'Lateral')} · YZ</option>
        </select>
      </label>
      <svg
        role="img"
        aria-label={t('Stormwater routes', 'Percursos pluviais')}
        viewBox="0 0 280 178"
        style={{ width: '100%', background: '#f4f7f6', borderRadius: 8 }}
      >
        {axis === 1 &&
          floor?.rooms.map((r) => (
            <polygon
              key={r.name}
              points={r.boundary
                .map(([a, b]) => [X([a * 1000, b * 1000]), Y([a * 1000, b * 1000])])
                .join(' ')}
              fill="none"
              stroke="#b3c5bf"
            />
          ))}
        {model.routingMm?.shafts.map((s) => (
          <rect
            key={s.id}
            x={X(s.at)}
            y={
              Y(s.at) +
              (second === 2 ? (floor?.elevation ?? 0) * 1000 * scale : 0) -
              s.size[second]! * scale
            }
            width={s.size[first] * scale}
            height={s.size[second]! * scale}
            fill="#82c7bb55"
            stroke="#388171"
            strokeDasharray="3 2"
          />
        ))}
        {[...n.pipes.filter((p) => p !== pipe), ...(pipe ? [pipe] : [])].map((p) => {
          const color = colors[p.installation?.mode ?? 'unspecified']
          return (
            <g key={p.from} onClick={() => select(p.from)} style={{ cursor: 'pointer' }}>
              <title>
                {p.from} → {p.to}
              </title>
              <path
                d={'M' + X(p.start) + ' ' + Y(p.start) + ' L' + X(p.end) + ' ' + Y(p.end)}
                stroke={color}
                strokeWidth={p === pipe ? 5 : 2.5}
                strokeLinecap="round"
              />
              <circle
                cx={X(p.start)}
                cy={Y(p.start)}
                r={p === pipe ? 5 : 3}
                stroke={p === pipe ? '#142e37' : 'white'}
                fill={color}
              />
            </g>
          )
        })}
      </svg>
      <small>
        {count} {t('runs to review', 'troços a rever')} · {n.transitions.length}{' '}
        {t('transitions', 'transições')}
      </small>
      {run && pipe && (
        <div data-route={run.id}>
          <b style={{ color: colors[run.mode] }}>
            {run.id} · {modes[run.mode]}
          </b>{' '}
          {run.host}
          <br />
          {pipe.start[2]} → {pipe.end[2]} mm · {t('Envelope', 'Ocupação')} Ø{' '}
          {pipe.mm + 2 * run.clearance} mm
          <PipeSection model={model} pipe={pipe} />
          {n.transitions
            .filter((v) => v.from === run.id || v.to === run.id)
            .map((v) => (
              <div key={v.node}>
                {v.node} · {v.from} → {v.to}
              </div>
            ))}
          {run.findings.map((v) => (
            <div key={v.code + v.target} style={{ color: '#a44024' }}>
              {warnings[v.code]} · {v.target}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PipeSection({ model, pipe }: { model: Model; pipe: Network['pipes'][number] }) {
  const run = pipe.installation
  if (!run || pipe.kind !== 'downpipe') return null
  const [x, y] = pipe.start
  const shaft = model.routingMm?.shafts.find((s) => s.id === run.host)
  const wall = model.floors.flatMap((f) =>
    f.walls.filter((w) => f.name + '/' + w.id === run.host),
  )[0]
  if (!shaft && !wall) return null
  const r = pipe.mm / 2,
    outer = r + run.clearance
  const width = shaft?.size[0] ?? (wall!.alongX ? 600 : wall!.thickness * 1000)
  const depth = shaft?.size[1] ?? (wall!.alongX ? wall!.thickness * 1000 : 600)
  const cx = shaft ? x - shaft.at[0] : width / 2 + (wall!.alongX ? 0 : x - wall!.axis * 1000)
  const cy = shaft
    ? depth - y + shaft.at[1]
    : depth / 2 + (wall!.alongX ? wall!.axis * 1000 - y : 0)
  const left = Math.min(0, cx - outer) - 12,
    top = Math.min(0, cy - outer) - 12
  return (
    <details open data-section={run.id}>
      <summary>
        {t('Horizontal section', 'Corte horizontal')} ·{' '}
        {shaft ? width + ' × ' + depth : Math.round(wall!.thickness * 1000)} mm
      </summary>
      <svg
        role="img"
        aria-label={run.id}
        style={{ width: '100%', maxHeight: 145 }}
        viewBox={[
          left,
          top,
          Math.max(width, cx + outer) + 12 - left,
          Math.max(depth, cy + outer) + 12 - top,
        ].join(' ')}
      >
        <rect
          width={width}
          height={depth}
          stroke="#6b817d"
          strokeWidth="3"
          fill={shaft ? '#eff9f7' : '#dce4e1'}
        />
        <circle
          cx={cx}
          cy={cy}
          r={outer}
          stroke="#934531"
          fill="none"
          strokeWidth="3"
          strokeDasharray="9 6"
        />
        <circle cx={cx} cy={cy} r={r} fill="white" stroke={colors[run.mode]} strokeWidth="6" />
      </svg>
    </details>
  )
}
