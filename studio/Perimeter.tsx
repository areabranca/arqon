import { useState, useEffect } from 'react'
import { perimeterReview } from '../sdk/perimeter'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'

const labels: Record<string, string> = {
  noLap: t('Missing overlap', 'Falta sobreposição'),
  gap: t('Disconnected faces', 'Faces descontínuas'),
  lapRange: t('Check overlap width', 'Rever largura da sobreposição'),
  unjoined: t('Undeclared joint', 'Junta por definir'),
  port: t('Check chamber face, level and free port', 'Rever face, cota e entrada livre na caixa'),
  seal: t('Review seal', 'Rever selagem'),
  sleeve: t('Review sleeve', 'Rever manga'),
  fabric: t('No geotextile', 'Sem geotêxtil'),
  gravel: t('No gravel', 'Sem brita'),
  fall: t('Flat or uphill run', 'Troço horizontal ou ascendente'),
  blocked: t('Blocked', 'Obstrução'),
  outfall: t('No outfall', 'Sem descarga'),
  missing: t('Missing bore', 'Falta furo'),
  raisedOutlet: t('Raised outlet', 'Saída elevada'),
}
function issue(code: string) {
  const [id, ...rest] = code.split('/')
  return [labels[id!] ?? id, ...rest].join(' · ')
}
export function Perimeter({
  model,
  selected,
  source,
  save,
  compile,
  disabled,
}: {
  model: Model
  selected: string
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const systems = perimeterReview(model)
  const [current, select] = useState(selected),
    [error, warn] = useState('')
  useEffect(() => {
    select(selected)
    warn('')
  }, [selected])
  const options = systems.flatMap((s) =>
    [...s.liners, ...s.drains].map((item) => ({
      s,
      item,
      key:
        s.floor +
        '.@foundation/' +
        s.id +
        '/' +
        ('lap' in item ? 'membrane' : 'perimeterDrain') +
        '/' +
        item.id,
    })),
  )
  const row =
    options.find((q) => q.key === current) ??
    options.find((q) => 'join' in q.item && q.item.join) ??
    options[0]
  if (!row) return <p>{t('Open Perimeter.arq', 'Abra Perimeter.arq')}</p>
  const { s, item, key } = row
  const d = 'path' in item ? item : s.drains[0]
  const l = 'lap' in item ? item : undefined
  const lines = source.split('\n'),
    line = lines[item.line - 1] ?? ''
  const lap =
    /^(\s*membrane\s+\w+\s+host\s+\w+\s+face\s+\w+\s+material\s+\w+\s+thickness\s+[\d.]+\s*(?:mm|cm|m)\s+join\s+\w+\s+lap\s+)[\d.]+\s*(?:mm|cm|m)(\s*(?:\/\/.*)?)$/
  const alerts = [...s.liners, ...s.drains].flatMap((v) =>
    v.issues.map((a) => v.id + ' · ' + issue(a)),
  )
  const width = d ? d.diameter + 2 * d.gravel : 1
  const levels = d?.path.map((q) => q[2]) ?? [0],
    hi = Math.max(...levels),
    lo = Math.min(...levels)
  const profile = d?.path.map((p, i) => [
    16 + (268 * d.segments.slice(0, i).reduce((a, b) => a + b.lengthM, 0)) / d.lengthM,
    22 + (47 * (hi - p[2])) / Math.max(1, hi - lo),
  ])
  return (
    <div className="routeReview" data-air={s.id} data-perimeter={s.id}>
      <strong>
        {s.id} · {s.areaM2.toFixed(2)} m² {t('including laps', 'com sobreposições')}
      </strong>
      <select
        value={key}
        aria-label={t('Element', 'Elemento')}
        onChange={(e) => {
          select(e.target.value)
          warn('')
        }}
      >
        {options.map((q) => (
          <option key={q.key} value={q.key}>
            {q.s.id} / {q.item.id} · {'lap' in q.item ? q.item.host : t('Drain', 'Dreno')}
          </option>
        ))}
      </select>
      {s.uncovered.map((id) => (
        <span data-issue key={id}>
          {id} · {t('No membrane', 'Sem membrana')}
        </span>
      ))}
      {alerts.map((a, i) => (
        <span data-issue key={i}>
          {a}
        </span>
      ))}
      {l && (
        <>
          <span>
            {l.material} · {l.thickness} mm · {l.areaM2.toFixed(2)} m²
          </span>
          {l.join && (
            <>
              <b>
                {l.join} → {l.id} · {l.seamMm / 1000} m
              </b>
              {lap.test(line) ? (
                <form
                  key={key + line}
                  onSubmit={(e) => {
                    e.preventDefault()
                    const mm = Number(new FormData(e.currentTarget).get('lap'))
                    if (!Number.isSafeInteger(mm) || mm < 0) return
                    lines[item.line - 1] = line.replace(
                      lap,
                      (_, a: string, b: string) => a + mm + ' mm' + b,
                    )
                    const next = lines.join('\n'),
                      r = compile(next)
                    if (
                      !r.success ||
                      r.model.routingMm?.foundations
                        ?.find((f) => f.id === s.id)
                        ?.liners?.find((p) => p.id === l.id)?.lap !== mm
                    ) {
                      warn(t('Review source', 'Rever fonte'))
                      return
                    }
                    warn('')
                    if (next !== source) save(next)
                  }}
                >
                  <label>
                    {t('Overlap', 'Sobreposição')} (mm)
                    <input
                      type="number"
                      name="lap"
                      min="0"
                      required
                      defaultValue={l.lap}
                      disabled={disabled}
                    />
                  </label>
                  <button id="air-save" disabled={disabled}>
                    {t('Apply', 'Aplicar')}
                  </button>
                </form>
              ) : (
                <span>{t('Edit in source', 'Editar na fonte')}</span>
              )}
              {error && <span role="alert">{error}</span>}
            </>
          )}
        </>
      )}
      {d && (
        <>
          <b>
            {d.id} · {d.lengthM.toFixed(2)} m · Ø {d.diameter} mm
          </b>
          <svg
            viewBox="0 0 300 119"
            style={{ width: '100%', background: '#f1f7f6', borderRadius: 8 }}
            aria-label={t('Drain section', 'Corte do dreno')}
          >
            <defs>
              <pattern id="aggregate" width="17" height="14" patternUnits="userSpaceOnUse">
                <path d="M1 4L6 1 11 5 6 9Z M12 11l3 -4 2 5 -4 2Z" fill="#c7b694" />
              </pattern>
            </defs>
            <rect
              x="14"
              y="12"
              width="94"
              height="94"
              fill={d.gravel ? 'url(#aggregate)' : 'none'}
              stroke={d.fabric ? '#058371' : '#9fafab'}
              strokeWidth="3"
              strokeDasharray={d.fabric ? '6 2' : '1 3'}
            />
            <circle
              cx="61"
              cy="59"
              r={(47 * d.diameter) / width}
              stroke="#125379"
              strokeWidth="3"
              fill="#daedfa"
            />
            <g fill="#203f48" fontSize="12">
              <text x="126" y="28" fontWeight="bold">
                {width} × {width} mm
              </text>
              <text x="126" y="51">
                {t('Gravel', 'Brita')} · {d.gravel} mm
              </text>
              <text x="126" y="72">
                {d.gravelM3.toFixed(3)} m³
              </text>
              <text x="126" y="94">
                {t('Geotextile', 'Geotêxtil')} · {d.fabricM2.toFixed(2)} m²
              </text>
            </g>
          </svg>
          <span>
            {t('Axis profile · exaggerated heights', 'Perfil do eixo · alturas ampliadas')}
          </span>
          <svg
            viewBox="0 0 300 94"
            style={{ width: '100%', background: '#f1f7f6', borderRadius: 8 }}
          >
            {profile
              ?.slice(1)
              .map(([x, y], i) => (
                <line
                  key={i}
                  x1={profile[i]![0]}
                  y1={profile[i]![1]}
                  x2={x}
                  y2={y}
                  stroke={d.segments[i]!.fallPercent > 0 ? '#087968' : '#ce481e'}
                  strokeWidth="4"
                />
              ))}
            <text x="8" y="14" fontSize="11">
              {levels[0]} mm
            </text>
            <text x="292" y="88" textAnchor="end" fontSize="11">
              {levels.at(-1)} mm
            </text>
          </svg>
          <span>{d.segments.map((p) => p.fallPercent.toFixed(2) + '%').join(' · ')}</span>
          <div data-room>
            {d.network} / {d.pathToOutfall.join(' → ')}
            {d.side && (
              <div>
                {d.side} · {d.invert} mm
              </div>
            )}
          </div>
        </>
      )}
      <small>
        {t(
          'Geometry only. Verify sealing and capacity.',
          'Apenas geometria. Rever estanquidade e capacidade.',
        )}
      </small>
    </div>
  )
}
