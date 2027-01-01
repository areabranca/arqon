import { Excavation } from './Excavation'
import {Grading} from './Grading'
import { GridContours } from './SurveyDxf'
import {SurveyImport} from './SurveyImport'
import { useEffect, useState } from 'react'
import { terrainReview } from '../sdk/terrain'
import type { Model, Result } from '../sdk/model'
import { t } from '../web/locale'
import type { BuildView } from '../web/construction-view'

const n = (x: number) => Number(x.toFixed(2)).toString()
export function Terrain({
  model,
  selected,
  view,
  change,
  source,
  save,
  compile,
  disabled,
}: {
  model: Model
  selected: string
  view: BuildView
  change: (v: BuildView) => void
  source: string
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const grid = model.routingMm?.terrain,
    s = terrainReview(model)
  const [error, warn] = useState('')
  useEffect(() => {
    const id = selected.split('/buried/')[1]
    if (id && 'Buried/' + id !== view.route) change({ ...view, route: 'Buried/' + id })
    warn('')
  }, [selected])
  const survey=<SurveyImport model={model} source={source} save={save} compile={compile} disabled={disabled}/>
  if (!grid || !s) return survey
  const d = s.runs.find((a) => a.id === view.route) ?? s.runs[0]
  const pts = d?.segments.flatMap((v) => v.samples) ?? []
  const levels = pts
    .flatMap((p) => [
      p.existing,
      p.proposed,
      p.point[2] + (d?.diameter ?? 0) / 2,
      p.point[2] - (d?.diameter ?? 0) / 2,
    ])
    .filter((v): v is number => v !== null)
  const high = Math.max(...levels),
    low = Math.min(...levels)
  const X = (x: number) => 12 + (276 * x) / Math.max(1, (d?.lengthM ?? 0) * 1000),
    Y = (z: number) => 22 + (76 * (high - z)) / Math.max(1, high - low)
  const run = grid.buried.find((r) => 'Buried/' + r.id === d?.id)
  const lines = source.split('\n')
  const idx = run
    ? lines.findIndex((line) =>
        new RegExp('^\\s*buried\\s+' + run.id + '\\s+[^/{}]+\\]\\s*(?://.*)?$').test(line),
      )
    : -1
  const z = run?.path[0]?.[2]
  const flat = idx >= 0 && run?.path.every((p) => p[2] === z)
  return (
    <div className="routeReview" data-air={s.id} data-terrain={s.id}>
      {survey}
      <GridContours grid={grid} interval={view.contourMm??0} change={contourMm=>change({...view,contourMm})}/>
      <strong>
        {s.id} · {n(s.areaM2)} m² · {s.floor} = {n(s.datum / 1000)} m
      </strong>
      {s.pads.length?<small>{t('Graded proposal','Proposta modelada')} · {s.pads.length} {t('pad(s)','plataforma(s)')}</small>:s.tin&&<small>{t('Proposal','Proposta')} {s.tin.proposal==='grid'?t('grid','em grelha'):'TIN'}</small>}
      {s.tin&&(s.areaM2+1e-6<s.existingAreaM2||s.areaM2+1e-6<s.proposedAreaM2)&&<p role="alert">{t('Partial coverage. Volumes only include the overlap.','Cobertura parcial. Os volumes abrangem apenas a área comum.')} {n(s.existingAreaM2)} / {n(s.proposedAreaM2)} m²</p>}
      <select
        id="terrain-phase"
        aria-label={t('Surface', 'Superfície')}
        value={view.surface ?? 'both'}
        onChange={(e) =>
          change({ ...view, surface: e.target.value as NonNullable<BuildView['surface']> })
        }
      >
        <option value="both">{t('Compare surfaces', 'Comparar superfícies')}</option>
        <option value="existing">{t('Existing', 'Existente')}</option>
        <option value="proposed">{t('Proposed', 'Proposto')}</option>
        {s.excavation&&<>
          <option value="excavation">{t('Footing and trench excavation','Escavação de sapatas e valas')}</option>
          <option value="shared">{t('Overlapping excavation','Sobreposição de escavações')}</option>
          <option value="backfill">{t('Backfill','Reaterro')}</option>
        </>}
        <option value="off">{t('Hide surfaces', 'Ocultar superfícies')}</option>
      </select>
      <div data-room>
        {t('Cut', 'Escavação')} <b>{n(s.cutM3)} m³</b> · {t('Fill', 'Aterro')}{' '}
        <b>{n(s.fillM3)} m³</b>
      </div>
      {s.excavation&&<Excavation key={source} {...{model,source,view,change,compile,save,disabled}}/>}
      <Grading rooms={model.floors.find(f=>f.name===grid.floor)?.rooms??[]} grid={grid} selected={selected} report={s} source={source} compile={compile} disabled={disabled} save={next=>{save(next);change({...view,surface:'proposed'})}}/>
      {d && (
        <>
          <select
            id="terrain-run"
            aria-label={t('Service', 'Rede')}
            value={d.id}
            onChange={(e) => {
              warn('')
              change({ ...view, route: e.target.value })
            }}
          >
            {s.runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.low || r.outside ? '⚠ ' : ''}
                {r.id} · Ø{r.diameter}
              </option>
            ))}
          </select>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <b style={{ color: '#946026' }}>● {t('Existing', 'Existente')}</b>
            <b style={{ color: '#05765e' }}>● {t('Proposed', 'Proposto')}</b>
            <b style={{ color: '#215bb0' }}>● {t('Pipe', 'Tubo')}</b>
          </div>
          <svg
            viewBox="0 0 300 120"
            style={{ width: '100%', background: '#f2f7f6', borderRadius: 8 }}
            aria-label={t('Longitudinal profile', 'Perfil longitudinal')}
          >
            {[22, 60, 98].map((y) => (
              <path key={y} d={'M12 ' + y + 'h276'} stroke="#d9e3df" strokeDasharray="3 3" />
            ))}
            {pts.slice(1).map((b, i) => {
              const a = pts[i]!
              const x1 = X(a.stationMm),
                x2 = X(b.stationMm)
              return (
                <g key={i}>
                  <polygon
                    points={[
                      [x1, Y(a.point[2] - d.diameter / 2)],
                      [x1, Y(a.point[2] + d.diameter / 2)],
                      [x2, Y(b.point[2] + d.diameter / 2)],
                      [x2, Y(b.point[2] - d.diameter / 2)],
                    ]
                      .map((p) => p.join(','))
                      .join(' ')}
                    fill="#91bdf0"
                    stroke="#2466ac"
                    strokeWidth=".8"
                  />
                  {(['existing', 'proposed'] as const).map(
                    (k) =>
                      a[k] !== null &&
                      b[k] !== null && (
                        <line
                          key={k}
                          x1={x1}
                          x2={x2}
                          y1={Y(a[k])}
                          y2={Y(b[k])}
                          strokeWidth="2.5"
                          stroke={k === 'existing' ? '#ad742e' : '#05765e'}
                        />
                      ),
                  )}
                </g>
              )
            })}
            {d.worst && (
              <line
                x1={X(d.worst.stationMm)}
                x2={X(d.worst.stationMm)}
                y1={Y(d.worst.proposed!)}
                y2={Y(d.worst.point[2] + d.diameter / 2)}
                stroke={d.low ? '#da4417' : '#162e31'}
                strokeWidth="3"
              />
            )}
            <g fontSize="11" fill="#345052">
              <text x="10" y="14">
                {n(high)} mm
              </text>
              <text x="10" y="114">
                {n(low)} mm
              </text>
              <text x="290" textAnchor="end" y="114">
                {n(d.lengthM)} m
              </text>
            </g>
          </svg>
          <small>
            {t('Local levels · exaggerated heights', 'Cotas locais · alturas ampliadas')}
          </small>
          {d.outside && (
            <span data-issue>{t('Incomplete survey coverage', 'Percurso fora da grelha')}</span>
          )}
          {d.worst && (
            <strong data-cover style={{ color: d.low ? '#ad390c' : '#096857' }}>
              {t('Minimum cover', 'Recobrimento mínimo')} {n(d.worst.cover!)} mm ·{' '}
              {t('target', 'objetivo')} {s.cover} mm
            </strong>
          )}
          {flat && run && (
            <form
              key={run.id + z}
              onSubmit={(e) => {
                e.preventDefault()
                const mm = Number(new FormData(e.currentTarget).get('elevation'))
                if (!Number.isSafeInteger(mm)) return
                const line = lines[idx]!,
                  end = line.indexOf(']') + 1
                lines[idx] =
                  line.slice(0, end).replace(/,\s*-?[\d.]+\s*(mm|cm|m)\s*\)/g, ', ' + mm + ' mm)') +
                  line.slice(end)
                const next = lines.join('\n'),
                  r = compile(next)
                if (
                  !r.success ||
                  !r.model.routingMm?.terrain?.buried
                    .find((q) => q.id === run.id)
                    ?.path.every((p) => p[2] === mm)
                ) {
                  warn(t('Review source', 'Rever fonte'))
                  return
                }
                warn('')
                if (next !== source) save(next)
              }}
            >
              <label>
                {t('Axis Z (mm)', 'Cota do eixo (mm)')}
                <input
                  type="number"
                  required
                  name="elevation"
                  defaultValue={z}
                  disabled={disabled}
                />
              </label>
              <button id="air-save" disabled={disabled}>
                {t('Apply', 'Aplicar')}
              </button>
            </form>
          )}
          {error && <span role="alert">{error}</span>}
        </>
      )}
      <b>
        {t('Clearance', 'Afastamento')} · {s.separation} mm · {s.clashes.results.length}
        {s.clashes.truncated ? '+' : ''} {t('issues', 'avisos')}
      </b>
      {s.clashes.results.map((c, i) => (
        <div data-issue key={i}>
          {c.a.split('/').at(-1)} × {c.b.split('/').at(-1)} · {n(c.clearMm)} mm
        </div>
      ))}
      {s.vents.map((v) => (
        <span key={v.id} style={{ color: v.buried ? '#ad390c' : undefined }}>
          {v.id} ·{' '}
          {v.clearMm === null
            ? t('Outside surface', 'Fora da superfície')
            : (v.buried ? t('Buried', 'Enterrado') : t('Clear', 'Livre')) +
              ' · ' +
              n(v.clearMm) +
              ' mm'}
        </span>
      ))}
      {s.members.length > 0 && (
        <details>
          <summary>{t('Foundation depth', 'Profundidade das fundações')}</summary>
          {s.members.map((h) => (
            <p key={h.id}>
              {h.id} · {n(h.absoluteBaseMm / 1000)} m ·{' '}
              {h.outside
                ? t('Partial survey', 'Grelha incompleta')
                : n(h.minDepthMm!) + ' – ' + n(h.maxDepthMm!) + ' mm'}
            </p>
          ))}
        </details>
      )}
      <small>
        {t(
          'Project targets only. Confirm survey and design.',
          'Objetivos do projeto. Validar levantamento e soluções.',
        )}
      </small>
    </div>
  )
}
