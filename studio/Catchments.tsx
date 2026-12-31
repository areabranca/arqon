import { skylights } from '../sdk/skylights'
import { assemblySheet, lightSections, sectionDXF } from '../sdk/sections'
import { useState } from 'react'
import { t } from '../web/locale'
import { catchments } from '../sdk/catchments'
import { basinColor, seamColor, type Study } from '../web/catchment-view'
import type { Model, Result } from '../sdk/model'
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
const labels: Record<string, string> = {
  outlet: t('Outlet', 'Ralo'),
  pond: t('Depression', 'Depressão'),
  level: t('Level valley', 'Laró horizontal'),
  flat: t('Flat plane', 'Água horizontal'),
  edge: t('Free edge', 'Bordo livre'),
  open: t('Open end', 'Extremo livre'),
}
export function Catchments(props: Props) {
  const studies = catchments(props.model)
  const [id, select] = useState('')
  const c = studies.find((r) => r.spec.id === id) ?? studies[0]
  if (!c && skylights(props.model).length) return <Lights {...props} />
  if (!c)
    return (
      <section>
        {t(
          'Open Catchments.arq or add @catchment to your project.',
          'Abra Catchments.arq ou adicione @catchment ao projeto.',
        )}
      </section>
    )
  return (
    <section className="membranes">
      <label>
        {t('Roof', 'Cobertura')}
        <select value={c.spec.id} onChange={(e) => select(e.target.value)}>
          {studies.map((r) => (
            <option key={r.spec.id}>{r.spec.id}</option>
          ))}
        </select>
      </label>
      <Lights {...props} />
      <Editor {...props} c={c} key={c.spec.id + c.spec.points.length} />
    </section>
  )
}
function Editor({ source, compile, save, disabled, c }: Props & { c: Study }) {
  const { spec } = c
  const [error, setError] = useState('')
  const [node, setNode] = useState(spec.outlets[0] ?? 0)
  const xs = spec.points.map((p) => p[0]),
    ys = spec.points.map((p) => p[1])
  const left = Math.min(...xs),
    top = Math.max(...ys),
    width = Math.max(...xs) - left,
    height = top - Math.min(...ys)
  const scale = Math.min(264 / width, 145 / height)
  const x = (n: number) => 145 + (n - left - width / 2) * scale,
    y = (n: number) => 84 + (top - n - height / 2) * scale
  function apply(outlets: number[], points = spec.points) {
    const sep = source.includes('\r\n') ? '\r\n' : '\n',
      lines = source.split(sep)
    lines[c.line - 1] = '// @catchment ' + JSON.stringify({ ...spec, points, outlets })
    const next = lines.join(sep),
      check = compile(next)
    if (!check.success) {
      setError(check.diagnostics[0]?.message ?? 'C050')
      return
    }
    setError('')
    if (next !== source) save(next)
  }
  function toggle(n: number) {
    apply(
      spec.outlets.includes(n)
        ? spec.outlets.filter((i) => i !== n)
        : [...spec.outlets, n].sort((a, b) => a - b),
    )
  }
  return (
    <>
      <strong>
        {c.planes.length} {t('planes', 'águas')} · {c.planM2.toFixed(2)} m²
      </strong>
      <small>
        {t('Inclined area', 'Área inclinada')} {c.surfaceM2.toFixed(2)} m²
      </small>
      <svg
        role="img"
        aria-label={t('Catchment plan', 'Bacias em planta')}
        width="100%"
        viewBox="0 0 290 168"
      >
        {c.regions.map(({ polygon, target }, i) => (
          <polygon
            key={i}
            points={polygon.map((p) => x(p[0] * 1000) + ',' + y(p[1] * 1000)).join(' ')}
            fill={basinColor(target)}
            stroke={basinColor(target)}
            strokeWidth=".7"
          />
        ))}
        {c.edges.map(
          ({ a, b, kind }, i) =>
            kind !== 'transfer' && (
              <line
                key={i}
                x1={x(xs[a]!)}
                x2={x(xs[b]!)}
                y1={y(ys[a]!)}
                y2={y(ys[b]!)}
                stroke={seamColor[kind]}
                strokeWidth="1.7"
              />
            ),
        )}
        {spec.points.map(([u, v], n) => (
          <g key={n} transform={'translate(' + x(u) + ' ' + y(v) + ')'}>
            <circle r="9" stroke="#fff" fill={spec.outlets.includes(n) ? '#102e3a' : '#fff'} />
            <text
              textAnchor="middle"
              y="4"
              fill={spec.outlets.includes(n) ? '#fff' : '#102e3a'}
              fontSize="11"
            >
              {n}
            </text>
          </g>
        ))}
      </svg>
      <small>
        {(['ridge', 'hip', 'valley'] as const).map((k, i) => (
          <span key={k} style={{ borderBottom: '3px solid ' + seamColor[k], marginRight: 8 }}>
            {[t('Ridge', 'Cumeeira'), t('Hip', 'Rincão'), t('Valley', 'Laró')][i]}{' '}
            {c.edges.filter((e) => e.kind === k).length}
          </span>
        ))}
      </small>
      {c.basins.map((b) => {
        const [kind, ...ns] = b.target.split('/')
        return (
          <div
            key={b.target}
            style={{ borderLeft: '5px solid ' + basinColor(b.target), paddingLeft: 8 }}
          >
            <strong>
              {labels[kind!]} {ns.join('–')} · {b.planM2.toFixed(2)} m²
            </strong>
            {kind === 'outlet' && !b.planM2 && <small> · {t('Unused', 'Sem contribuição')}</small>}
          </div>
        )
      })}
      <strong style={{ color: c.unassignedM2 ? '#b7481a' : '#087b66' }} id="catch-status">
        {t('Unassigned', 'Sem ralo')} · {c.unassignedM2.toFixed(2)} m²
      </strong>
      <div className="study-grid">
        <label>
          {t('Vertex', 'Vértice')}
          <select id="catch-node" value={node} onChange={(e) => setNode(Number(e.target.value))}>
            {spec.points.map((_, n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Height', 'Cota')} · mm
          <input
            key={node + '-' + spec.points[node]![2]}
            id="catch-z"
            type="number"
            defaultValue={spec.points[node]![2]}
          />
        </label>
      </div>
      <button disabled={disabled} id="catch-toggle" onClick={() => toggle(node)}>
        {spec.outlets.includes(node)
          ? t('Remove outlet', 'Remover ralo')
          : t('Add outlet', 'Adicionar ralo')}{' '}
        {node}
      </button>
      <button
        disabled={disabled}
        id="catch-height"
        onClick={() => {
          const z = (document.getElementById('catch-z') as HTMLInputElement).valueAsNumber
          apply(
            spec.outlets,
            spec.points.map((p, i) => (i === node ? [p[0], p[1], z] : p)),
          )
        }}
      >
        {t('Apply elevation', 'Aplicar cota')}
      </button>
      {error && <p role="status">{error}</p>}
      <small>
        {t('Projected areas. Geometry only.', 'Áreas em projeção. Análise geométrica.')}
      </small>
    </>
  )
}
function Lights(props: Props) {
  return (
    <>
      {skylights(props.model).map((l) => (
        <Light key={JSON.stringify(l.spec)} {...props} l={l} />
      ))}
    </>
  )
}
function Light({
  model,
  compile,
  source,
  save,
  disabled,
  l,
}: Props & { l: ReturnType<typeof skylights>[number] }) {
  const [spec, set] = useState(l.spec),
    [error, warn] = useState('')
  const fields = {
    x: 'X',
    y: 'Y',
    width: t('Width', 'Largura'),
    length: t('Length', 'Comprimento'),
    curb: t('Curb height', 'Altura do murete'),
    insulation: t('Insulation', 'Isolamento'),
    flashing: t('Apron', 'Rufo'),
  }
  function apply() {
    const lines = source.split(/\r?\n/)
    lines[l.line - 1] = '// @skylight ' + JSON.stringify(spec)
    const next = lines.join(source.includes('\r\n') ? '\r\n' : '\n')
    const r = compile(next)
    if (!r.success) return warn(r.diagnostics[0]?.message ?? 'K058')
    warn('')
    if (next !== source) save(next)
  }
  return (
    <details open className="membranes" data-sky={spec.id}>
      <summary>
        {t('Skylight', 'Claraboia')} · {spec.id}
      </summary>
      <p>
        {l.host} · {l.planM2} m² · −{l.removedM3} m³
      </p>
      <p>
        {t('Glazing', 'Vidro')} · {l.glassM2.toFixed(3)} m²
      </p>
      <p>
        {l.drainage === 'diversion'
          ? t('Review runoff around the curb', 'Rever desvio da água junto ao murete')
          : t('Check ponding and falls', 'Rever empoçamento e pendentes')}{' '}
        · {l.targets.join(', ')}
      </p>
      <fieldset disabled={disabled}>
        {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
          <label key={k}>
            {fields[k]} (mm)
            <input
              type="number"
              data-sky-field={k}
              value={spec[k]}
              onChange={(e) => set({ ...spec, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={!!spec.open}
            onChange={(e) => set({ ...spec, open: e.target.checked })}
          />
          {t('Unfilled opening', 'Vão sem caixilharia')}
        </label>
        <button data-sky-apply onClick={apply}>
          {t('Apply opening', 'Aplicar vão')}
        </button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
      {lightSections(model, l).map((s) => (
        <details key={s.axis}>
          <summary>
            {t('Section', 'Corte')} {s.axis}
          </summary>
          <img
            style={{ width: '100%' }}
            alt={s.target}
            src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(assemblySheet(s, 5))}
          />
          {([5, 10] as const).map((n) => (
            <a
              key={n}
              download={spec.id + '-' + s.axis + '-1-' + n + '.svg'}
              href={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(assemblySheet(s, n))}
            >
              {' '}
              SVG 1:{n}{' '}
            </a>
          ))}
          <a
            download={spec.id + '-' + s.axis + '.dxf'}
            href={'data:application/dxf,' + encodeURIComponent(sectionDXF(s))}
          >
            {' '}
            DXF{' '}
          </a>
        </details>
      ))}
    </details>
  )
}
