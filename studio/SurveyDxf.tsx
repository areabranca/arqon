import { useState } from 'react'
import { t } from '../web/locale'
import type { inspectSurvey } from '../sdk/survey-import'
import type { surveyDxfLayers, SurveyLayer } from '../sdk/survey-dxf'
import type { TerrainGrid } from '../sdk/model'
import { gridContours, type Point } from '../sdk/terrain-grid'

type Report = Awaited<ReturnType<typeof inspectSurvey>>['report']
export type Layers = ReturnType<typeof surveyDxfLayers>
export function LayerPicker({
  info,
  selection,
  change,
}: {
  info: Layers
  selection: SurveyLayer[]
  change: (s: SurveyLayer[]) => void
}) {
  return (
    <div className="wide dxfLayers">
      <strong>
        DXF · {info.unit ?? t('Choose units', 'Escolha a unidade')} · {info.layers.length} layers
      </strong>
      <small>
        {t(
          'Model space only. Other entities skipped',
          'Só espaço de modelo. Outras entidades ignoradas',
        )}{' '}
        · {info.layers.reduce((n, r) => n + r.other, 0)} · {t('Paper', 'Papel')} {info.paper}
      </small>
      {info.layers.map(({ layer, points, lines }) => {
        function input(spot: boolean, count: number) {
          if (!count) return null
          const matches = (s: SurveyLayer) => s.layer === layer && (s.role === 'points') === spot
          return (
            <label>
              {layer} · {count}{' '}
              {spot ? 'POINT' : count === 1 ? t('line', 'linha') : t('lines', 'linhas')}
              <select
                value={selection.find(matches)?.role ?? ''}
                onChange={(e) => {
                  const next = selection.filter((s) => !matches(s))
                  if (e.target.value)
                    next.push({ layer, role: e.target.value as SurveyLayer['role'] })
                  change(next)
                }}
              >
                <option value="">{t('Ignore', 'Ignorar')}</option>
                {spot ? (
                  <option value="points">{t('Spot heights', 'Pontos cotados')}</option>
                ) : (
                  <>
                    <option value="contour">{t('Contours', 'Curvas de nível')}</option>
                    <option value="breakline">{t('Breaklines', 'Linhas de quebra')}</option>
                  </>
                )}
              </select>
            </label>
          )
        }
        return (
          <div key={layer}>
            {input(true, points)}
            {input(false, lines)}
          </div>
        )
      })}
    </div>
  )
}

function projection(xs: number[], ys: number[]) {
  const x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    w = Math.max(...xs) - x0,
    h = Math.max(...ys) - y0
  const s = Math.min(264 / w, 176 / h)
  const X = (x: number) => +(150 + (x - x0 - w / 2) * s).toFixed(2)
  const Y = (y: number) => +(104 - (y - y0 - h / 2) * s).toFixed(2)
  return { X, Y, xy: ([x, y]: Point) => X(x) + ',' + Y(y) }
}
const contour = '#126a64',
  breakline = '#b24215'
export function TinMap({ report: r }: { report: Report }) {
  const [mesh, show] = useState(true)
  const tin = r.tin!
  const { vertices, paths, faces, spots } = tin
  const { X, Y, xy } = projection(
    vertices.map((p) => p[0]),
    vertices.map((p) => p[1]),
  )
  const at = (i: number) => xy(vertices[i]!)
  const z = (p: Point) => ((p[2] + r.datumMm) / 1000).toFixed(3) + ' m'
  return (
    <>
      <strong>
        TIN · {faces.length} {t('triangles', 'triângulos')} · {tin.omitted}{' '}
        {tin.omitted === 1
          ? t('skipped entity', 'entidade ignorada')
          : t('skipped entities', 'entidades ignoradas')}
      </strong>
      <svg
        className="topoMap"
        viewBox="0 0 300 208"
        aria-label={t('DXF contours and breaklines', 'Curvas e linhas de quebra DXF')}
      >
        {mesh && (
          <path
            d={faces.map((f) => 'M' + f.map(at).join('L') + 'Z').join('')}
            fill="none"
            stroke="#aec4c1"
            strokeWidth=".6"
          />
        )}
        {paths.map(({ role, layer, indices }, i) => {
          const p = vertices[indices[Math.floor(indices.length / 2)]!]!
          const level = role === 'contour'
          return (
            <g key={i}>
              <polyline
                points={indices.map(at).join(' ')}
                fill="none"
                stroke={level ? contour : breakline}
                strokeWidth={level ? 1.7 : 2.5}
              >
                <title>
                  {layer} · {level ? z(p) : t('Breakline', 'Quebra')}
                </title>
              </polyline>
              {level && paths.length <= 14 && (
                <text
                  x={X(p[0])}
                  y={Y(p[1]) - 5}
                  textAnchor="middle"
                  fill={contour}
                  stroke="#f4f9f8"
                  strokeWidth="3"
                  paintOrder="stroke"
                  fontSize="10"
                >
                  {z(p)}
                </text>
              )}
            </g>
          )
        })}
        {spots.map((index, i) => {
          const p = vertices[index]!
          return (
            <circle key={i} cx={X(p[0])} cy={Y(p[1])} r="2" fill="#243f55">
              <title>{z(p)}</title>
            </circle>
          )
        })}
        {r.controls?.checks.map(({ point, tinDeltaMm }, i) =>
          tinDeltaMm === null ? null : (
            <path key={i} d={'M' + xy(point) + 'm-4 0h8m-4 -4v8'} stroke="#7844ab" strokeWidth="2">
              <title>Δ {tinDeltaMm} mm</title>
            </path>
          ),
        )}
      </svg>
      <small>
        <b style={{ color: contour }}>━ {t('Contours', 'Curvas')}</b> ·{' '}
        <b style={{ color: breakline }}>━ {t('Breaklines', 'Quebras')}</b> ·{' '}
        <b style={{ color: '#7844ab' }}>+ {t('Controls', 'Controlos')}</b> ·{' '}
        {t('Absolute levels', 'Cotas absolutas')}
      </small>
      <button type="button" onClick={() => show(!mesh)}>
        {mesh
          ? t('Hide triangles', 'Ocultar triângulos')
          : t('Show triangles', 'Mostrar triângulos')}
      </button>
      <small>
        {r.storage === 'tin'
          ? t(
              'The .arq keeps the vertices, faces, contours and breaklines.',
              'O .arq conserva vértices, faces, curvas e linhas de quebra.',
            )
          : t(
              'Only the sampled grid goes into .arq. Keep the DXF and report.',
              'Só a grelha amostrada passa ao .arq. Conserve o DXF e o relatório.',
            )}
        {tin.gridLineMaxMm !== null && (
          <>
            {' '}
            {t('Max. deviation along lines', 'Desvio máx. nas linhas')} ·{' '}
            {+tin.gridLineMaxMm.toFixed(2)} mm
          </>
        )}
      </small>
    </>
  )
}
export function Controls({ controls: c }: { controls: NonNullable<Report['controls']> }) {
  const stats = (v: typeof c.grid) =>
    v && (
      <>
        RMS {v.rmsMm === null ? '—' : +v.rmsMm.toFixed(2)} mm · {v.outside} {t('outside', 'fora')}
      </>
    )
  return (
    <details open>
      <summary>
        {t('Control points', 'Pontos de controlo')} · {c.date}
      </summary>
      {c.tin && <div>TIN · {stats(c.tin)}</div>}
      {c.grid && (
        <div>
          {t('Grid', 'Grelha')} · {stats(c.grid)}
        </div>
      )}
      <small>Δ (mm) = {t('surface − control', 'superfície − controlo')}</small>
      <div className="controlList">
        <table>
          <thead>
            <tr>
              <th>XY (m)</th>
              {c.tin && <th>Δ TIN</th>}
              {c.grid && <th>Δ {t('grid', 'grelha')}</th>}
            </tr>
          </thead>
          <tbody>
            {c.checks.map(({ point: [x, y], tinDeltaMm, gridDeltaMm }, i) => (
              <tr key={i}>
                <td>
                  {x / 1000}, {y / 1000}
                </td>
                {c.tin && <td>{tinDeltaMm ?? '—'}</td>}
                {c.grid && <td>{gridDeltaMm ?? '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export function GridContours({
  grid,
  interval,
  change,
}: {
  grid: TerrainGrid
  interval: number
  change: (n: number) => void
}) {
  const tin = grid.tin
  const { xy } = tin
    ? projection(
        tin.points.map((p) => p[0]),
        tin.points.map((p) => p[1]),
      )
    : projection(grid.xs, grid.ys)
  const { lo, hi, step, segments } = gridContours(grid, interval || 250)
  const paths = new Map<number, string[]>()
  for (const [a, b] of segments) {
    const level = (a[2] + grid.datum) / 1000
    const lines = paths.get(level) ?? []
    lines.push('M' + xy(a) + 'L' + xy(b))
    paths.set(level, lines)
  }
  return (
    <details className="topo">
      <summary>
        {tin
          ? t('TIN · Contours and breaklines', 'TIN · Curvas e linhas de quebra')
          : t('Existing grid contours', 'Curvas de nível da grelha existente')}
      </summary>
      {tin && (
        <p data-native-tin>
          {tin.points.length} {t('vertices', 'vértices')} · {tin.faces.length}{' '}
          {tin.faces.length === 1 ? t('triangle', 'triângulo') : t('triangles', 'triângulos')}
          <br />
          <b style={{ color: contour }}>
            ━ {tin.contours.length}{' '}
            {tin.contours.length === 1 ? t('contour', 'curva') : t('contours', 'curvas')}
          </b>{' '}
          ·{' '}
          <b style={{ color: breakline }}>
            ━ {tin.breaklines.length}{' '}
            {tin.breaklines.length === 1 ? t('breakline', 'quebra') : t('breaklines', 'quebras')}
          </b>
        </p>
      )}
      <label>
        {t('3D · Minimum interval (m)', '3D · Equidistância mínima (m)')}
        <select value={interval} onChange={(e) => change(+e.target.value)}>
          <option value="0">
            {tin
              ? t('Survey lines only', 'Apenas linhas do levantamento')
              : t('Hide in 3D', 'Ocultar em 3D')}
          </option>
          {[0.1, 0.25, 0.5, 1, 2, 5].map((h) => (
            <option key={h} value={h * 1000}>
              {h}
            </option>
          ))}
        </select>
      </label>
      <small>
        {(lo + grid.datum) / 1000} … {(hi + grid.datum) / 1000} m · Δ {step / 1000} m
      </small>
      {paths.size || tin ? (
        <svg
          className="topoMap"
          viewBox="0 0 300 208"
          aria-label={t('Grid contours', 'Curvas da grelha')}
        >
          {[...paths].map(([z, lines]) => (
            <path
              key={z}
              d={lines.join('')}
              stroke={tin ? '#9eb6b4' : contour}
              strokeWidth={Number.isInteger(z) ? 2 : 1}
              fill="none"
            >
              <title>{+z.toFixed(3)} m</title>
            </path>
          ))}
          {tin &&
            [tin.contours, tin.breaklines].map((lines, k) =>
              lines.map((path, i) => (
                <polyline
                  key={k + '-' + i}
                  points={path.map((j) => xy([...tin.points[j]!, grid.existing[j]!])).join(' ')}
                  stroke={k ? breakline : contour}
                  strokeWidth="2"
                  fill="none"
                >
                  <title>
                    {path.map((j) => (grid.existing[j]! + grid.datum) / 1000).join(' → ')} m
                  </title>
                </polyline>
              )),
            )}
        </svg>
      ) : (
        <p>{t('No contours at this interval', 'Sem curvas para esta equidistância')}</p>
      )}
    </details>
  )
}
