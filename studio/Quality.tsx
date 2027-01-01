import { useState } from 'react'
import type { quality } from '../sdk/quality.js'
import { t } from '../web/locale'
const name = (id: string) => id.split('.').at(-1)
const colors = { social: '#f8d6ac', private: '#cfdff6', service: '#bae6d8', circulation: '#f9edb7' }
export function Quality({ q }: { q: ReturnType<typeof quality> }) {
  const [id, set] = useState('')
  const route = q.routes.find((x) => x.id === id) ?? q.routes[0]
  const active = route?.status === 'connected' ? route : null
  const spaces = q.spaces.filter((x) => x.floor === active?.floor)
  const vertices = spaces.flatMap((x) => x.boundary)
  const xs = vertices.map((v) => v[0]),
    ys = vertices.map((v) => v[1])
  const x = Math.min(...xs),
    y = Math.max(...ys)
  const disconnected = q.spaces.filter((v) => v.reachable === false)
  return (
    <section className="quality">
      <h4>{t('Everyday routes', 'Percursos do dia a dia')}</h4>
      <div>
        {t('Circulation', 'Circulação')} ·{' '}
        {q.circulationPercent === null
          ? '—'
          : q.circulationM2 + ' m² · ' + q.circulationPercent.toFixed(1) + '%'}
      </div>
      {route && (
        <label>
          {t('Route', 'Percurso')}
          <select value={route.id} onChange={(e) => set(e.target.value)}>
            {q.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} · {name(r.from)} → {name(r.to)}
              </option>
            ))}
          </select>
        </label>
      )}
      {active ? (
        <>
          <strong>
            {active.distanceM ?? '—'} m · {t('Min. opening', 'Vão mínimo')}{' '}
            {active.minOpeningM ?? '—'} m
          </strong>
          <div>{active.path.map(name).join(' → ')}</div>
          {!!active.points.length && (
            <svg
              role="img"
              aria-label={active.id}
              viewBox={[
                x - 0.4,
                -y - 0.4,
                Math.max(...xs) - x + 0.8,
                y - Math.min(...ys) + 0.8,
              ].join(' ')}
            >
              <g transform="scale(1,-1)">
                {spaces.map((r) => (
                  <polygon
                    key={r.id}
                    points={r.boundary.join(' ')}
                    stroke="#48635c"
                    strokeWidth=".04"
                    fill={r.zone ? colors[r.zone] : '#eee'}
                  />
                ))}
                {q.furniture
                  .filter((f) => spaces.some((r) => r.id === f.room) && f.clear !== null)
                  .map((f) => (
                    <g key={f.id}>
                      <rect
                        {...f.use}
                        fill="none"
                        stroke="#a34123"
                        strokeWidth=".045"
                        strokeDasharray=".09 .06"
                      />
                      <rect {...f.body} fill="#a34123" />
                    </g>
                  ))}
                {q.sightlines
                  .filter((l) => spaces.some((r) => r.id === l.room))
                  .map((l) => (
                    <polyline
                      key={l.room}
                      points={l.points.join(' ')}
                      stroke="#a34123"
                      strokeDasharray=".1 .1"
                      strokeWidth=".06"
                    />
                  ))}
                <polyline
                  points={active.points.join(' ')}
                  fill="none"
                  stroke="#065b50"
                  strokeWidth=".1"
                />
                {q.doors
                  .filter((d) => active.doors.includes(d.id))
                  .map((d) => (
                    <circle
                      key={d.id}
                      cx={d.point[0]}
                      cy={d.point[1]}
                      r=".13"
                      stroke="white"
                      strokeWidth=".05"
                      fill="#065b50"
                    />
                  ))}
              </g>
              {spaces.map((r) => (
                <text
                  key={r.id}
                  x={r.center[0]}
                  y={-r.center[1] - 0.23}
                  fontSize=".32"
                  textAnchor="middle"
                  fill="#17312e"
                >
                  {name(r.id)}
                </text>
              ))}
            </svg>
          )}
          <div>
            {t(
              'Via room centres and door midpoints. Indicative only.',
              'Via centros dos compartimentos e das portas. Distância indicativa.',
            )}
          </div>
          {!!active.conflicts?.length && (
            <b>
              {t('Route crosses use area', 'Percurso cruza zona de uso')} ·{' '}
              {active.conflicts.join(', ')}
            </b>
          )}
          {!!active.privateTransit.length && (
            <div>
              {t('Private transit', 'Passagem privada')} · {active.privateTransit.join(', ')}
            </div>
          )}
        </>
      ) : (
        route && (
          <b>
            {route.status === 'unknown'
              ? t('Missing data or different floors', 'Faltam dados ou são pisos diferentes')
              : t('No door path', 'Sem ligação por portas')}
          </b>
        )
      )}
      {disconnected.length > 0 && (
        <div>
          {t('Unreachable by doors', 'Sem percurso por portas')} ·{' '}
          {disconnected.map((r) => r.id).join(', ')}
        </div>
      )}
      {q.furniture.map((f) => (
        <div key={f.id}>
          {f.id} ·{' '}
          {f.clear === null
            ? t('Unknown', 'Sem dados')
            : !f.fits
              ? t('Does not fit', 'Não cabe')
              : !f.clear
                ? t('Review clearance', 'Rever folga')
                : t('Clearance fits', 'Cabe com folga')}
        </div>
      ))}
      <details>
        <summary>{t('Zones, privacy and windows', 'Zonas, privacidade e janelas')}</summary>
        {q.spaces.map((r) => (
          <div key={r.id}>
            <span style={{ background: r.zone ? colors[r.zone] : '#eee' }}>{r.id}</span> ·{' '}
            {r.zone
              ? {
                  social: 'social',
                  private: t('private', 'privada'),
                  service: t('service', 'serviço'),
                  circulation: t('circulation', 'circulação'),
                }[r.zone]
              : '—'}{' '}
            · {r.windowPercent.toFixed(1)}%{' '}
            {r.windows.map((w) => (w.azimuth === null ? '?' : w.azimuth + '°')).join(', ')}
          </div>
        ))}
        <p>
          {t(
            'Gross window area / floor area and outward azimuth. Daylight and neighbour privacy need review.',
            'Área bruta das janelas / área do compartimento e azimute exterior. Rever luz natural e privacidade face aos vizinhos.',
          )}
        </p>
        {q.sightlines.map((l) => (
          <div key={l.room}>
            {t('Possible view from entrance', 'Possível vista da entrada')} → {l.room}
          </div>
        ))}
        {q.privacyReview.map((d) => (
          <div key={d}>
            {t('Review privacy', 'Rever privacidade')} · {d}
          </div>
        ))}
      </details>
    </section>
  )
}
