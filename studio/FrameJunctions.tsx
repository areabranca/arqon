import {Placement} from './Placement'
import { useMemo, useState } from 'react'
import { thermal, insulation } from '../sdk/thermal'
import { assemblySheet, sectionBuilder, sectionDXF } from '../sdk/sections'
import type { Model, Result } from '../sdk/model'
import type { BuildView } from '../web/construction-view'
import { t } from '../web/locale'
type Props = {
  model: Model
  source: string
  view: BuildView
  change: (v: BuildView) => void
  save: (s: string) => void
  compile: (s: string) => Result
  disabled: boolean
}
const labels: Record<string, string> = {
  'jamb-start': t('Start jamb', 'Ombreira inicial'),
  'jamb-end': t('End jamb', 'Ombreira final'),
  head: t('Head', 'Verga'),
  sill: t('Sill', 'Peitoril'),
  threshold: t('Threshold', 'Soleira'),
}
export function FrameJunctions(props: Props) {
  const { model, source, view, change } = props
  const data = useMemo(() => {
    try {
      return thermal(model, insulation(source))
    } catch {
      return null
    }
  }, [model, source])
  const rows = data?.frameJunctions ?? []
  const current = rows.find((r) => r.host === view.junctionHost) ?? rows[0]
  const [cut, setCut] = useState('')
  if (!current || !data)
    return (
      <p>
        {t(
          'Open FrameJunctions.arq or check the wall and insulation definitions.',
          'Abra FrameJunctions.arq ou verifique a parede e o isolamento.',
        )}
      </p>
    )
  const row = data.masonry.find((r) => r.spec.host === current.host)!
  const targets = data.findings.filter(
    (a) => a.walls.includes(current.host) && (!!a.opening || a.kind === 'L'),
  )
  const target =
    targets.find((a) => a.id === cut) ?? targets.find((a) => a.kind === 'head') ?? targets[0]
  const section = target && sectionBuilder(model, data)(target)
  const leaves = row.layers.filter((l) => l.kind === 'brick' || l.kind === 'thermal')
  const short = current.contacts.filter((c) => c.coverMm < c.nominalMm)
  return (
    <section className="membranes" id="frame-junctions">
      <label>
        {t('Wall', 'Parede')}
        <select
          value={current.host}
          onChange={(e) => change({ ...view, junctionHost: e.target.value, leaf: 0 })}
        >
          {rows.map((r) => (
            <option key={r.host}>{r.host}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Leaf', 'Pano')}
        <select
          id="junction-leaf"
          value={leaves.some((l) => l.index + 1 === view.leaf) ? view.leaf : 0}
          onChange={(e) => change({ ...view, leaf: +e.target.value })}
        >
          <option value={0}>{t('All leaves', 'Todos os panos')}</option>
          {leaves.map((l) => (
            <option key={l.index} value={l.index + 1}>
              #{l.index + 1} · {l.material} · {l.mm} mm · {l.netM2.toFixed(3)} m²
            </option>
          ))}
        </select>
      </label>
      <strong>{t('Insulation at frame', 'Isolamento sobre o pórtico')}</strong>
      {current.contacts.length === 0 ? (
        <span>{t('No EPS or XPS', 'Sem EPS ou XPS')}</span>
      ) : short.length ? (
        short.map((c) => (
          <b key={c.member + c.layer} style={{ color: '#a03f20' }}>
            {c.member} · {c.material} {c.coverMm} / {c.nominalMm} mm
          </b>
        ))
      ) : (
        <span>
          {current.contacts.length}{' '}
          {t('full thickness contacts', 'contactos com espessura integral')}
        </span>
      )}
      {current.faces.map((f) => (
        <div key={f.member} style={{ color: f.review ? '#a03f20' : 'inherit' }}>
          {f.member} · {t('Face deviation', 'Desvio de face')} #{f.layer} · {f.deviationMm} mm (±
          {f.toleranceMm}) {f.review ? t('Review', 'Rever') : ''}
        </div>
      ))}
      {current.corners.length > 0 && (
        <span>
          {t('Corner returns', 'Retornos de canto')} ·{' '}
          {current.corners.filter((c) => c.authored).length}/{current.corners.length}
        </span>
      )}
      {current.openings.map((o) => (
        <div key={o.id}>
          <strong>{o.id}</strong>
          {o.lintel ? (
            <div style={{ color: o.lintel.review ? '#a03f20' : 'inherit' }}>
              {t('Lintel', 'Verga')} {o.lintel.beam} ·{' '}
              {o.lintel.review ? t('Review', 'Rever') : t('Geometry', 'Geometria')}
              <br />
              {t('End projections', 'Entregas')} {o.lintel.startMm} / {o.lintel.endMm} mm ·{' '}
              {t('Gap', 'Folga')} {o.lintel.gapMm} mm
            </div>
          ) : (
            <div>{t('No linked lintel', 'Sem verga associada')}</div>
          )}
          {o.sill && (
            <div>
              {o.sill.id} · {o.sill.widthMm} × {o.sill.depthMm} × {o.sill.thicknessMm} mm
            </div>
          )}
          <Placement {...props} key={"placement"+source+o.id+current.host} target={current.host+"/"+o.id}/>
          <Edges
            {...props}
            key={source + o.id + current.host}
            prefix={current.host + '/' + o.id + '/'}
            edges={o.edges}
          />
        </div>
      ))}
      {target && section && (
        <>
          <label>
            {t('Detail', 'Pormenor')}
            <select id="junction-cut" value={target.id} onChange={(e) => setCut(e.target.value)}>
              {targets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.opening ? a.opening + ' · ' + labels[a.kind] : a.id}
                </option>
              ))}
            </select>
          </label>
          <img
            style={{ width: '100%' }}
            alt={target.id}
            src={
              'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(assemblySheet(section, 5))
            }
          />
          <div style={{ display: 'flex', gap: 12 }}>
            {([5, 10] as const).map((s) => (
              <a
                key={s}
                download={target.id.replaceAll('/', '-') + '-1-' + s + '.svg'}
                href={
                  'data:image/svg+xml;charset=utf-8,' +
                  encodeURIComponent(assemblySheet(section, s))
                }
              >
                SVG 1:{s}
              </a>
            ))}
            <a
              download={target.id.replaceAll('/', '-') + '.dxf'}
              href={'data:application/dxf,' + encodeURIComponent(sectionDXF(section))}
            >
              DXF
            </a>
          </div>
        </>
      )}
      <small>
        {t(
          'Geometry only. Verify loads and heat flow separately.',
          'Análise geométrica. Verificar as cargas e o fluxo térmico em separado.',
        )}
      </small>
    </section>
  )
}
function Edges({
  prefix,
  edges,
  source,
  compile,
  save,
  disabled,
}: Props & { prefix: string; edges: { name: string; mm: number }[] }) {
  const [values, set] = useState(edges)
  const [error, warn] = useState('')
  function apply() {
    const lines = source.split('\n').filter((l) => {
      const match = l.match(/^\s*\/\/\s*@return\b(.*)$/)
      return !match || !edges.some((edge) => prefix + edge.name === JSON.parse(match[1]!).target)
    })
    for (const { name, mm } of values)
      if (mm) lines.push('// @return ' + JSON.stringify({ target: prefix + name, mm }))
    const next = lines.join('\n'),
      r = compile(next)
    if (!r.success) return warn(r.diagnostics[0]?.message ?? 'Error')
    save(next)
  }
  return (
    <details>
      <summary>
        {t('Insulation returns', 'Retornos de isolamento')} · {edges.filter((e) => e.mm).length}/
        {edges.length}
      </summary>
      {values.map((edge) => (
        <label key={edge.name}>
          {labels[edge.name]} (mm)
          <input
            type="number"
            min={0}
            value={edge.mm}
            data-edge={edge.name}
            onChange={(e) =>
              set(values.map((v) => (v.name === edge.name ? { ...v, mm: +e.target.value } : v)))
            }
          />
        </label>
      ))}
      <small>{t('0 removes a return', '0 remove o retorno')}</small>
      <button disabled={disabled} onClick={apply}>
        {t('Apply returns', 'Aplicar retornos')}
      </button>
      {error && <p role="alert">{error}</p>}
    </details>
  )
}
