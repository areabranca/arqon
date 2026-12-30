import { useState } from 'react'
import { stormwater } from '../sdk/stormwater'
import { t } from '../web/locale'
import type { Model, Result } from '../sdk/model'
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
type Study = ReturnType<typeof stormwater>[number]
const labels: Record<string, string> = {
  blocked: t('Blocked', 'Obstrução'),
  level: t('Level pipe', 'Troço horizontal'),
  backfall: t('Backfall', 'Contrapendente'),
  disconnected: t('Disconnected', 'Sem ligação'),
  cycle: t('Cycle', 'Ciclo'),
  orphan: t('Unused', 'Isolado'),
  noRoute: t('No route', 'Sem percurso'),
  outsideBasin: t('Outside basin', 'Fora da bacia'),
  lowCrest: t('Low crest', 'Soleira baixa'),
  sharedRoute: t('Shared route', 'Percurso partilhado'),
  roofUnassigned: t('Unassigned roof area', 'Área sem ralo'),
}
export function Stormwater(props: Props) {
  const list = stormwater(props.model)
  const [roof, pick] = useState('')
  const n = list.find((q) => q.spec.roof === roof) ?? list[0]
  if (!n)
    return (
      <section>
        {t(
          'Open Stormwater.arq or add @stormwater to the project.',
          'Abra Stormwater.arq ou adicione @stormwater ao projeto.',
        )}
      </section>
    )
  return (
    <section className="membranes">
      <label>
        {t('Network', 'Rede')}
        <select value={n.spec.roof} onChange={(e) => pick(e.target.value)}>
          {list.map((q) => (
            <option key={q.spec.roof}>{q.spec.roof}</option>
          ))}
        </select>
      </label>
      <Editor key={n.spec.roof} {...props} n={n} />
    </section>
  )
}
function Editor({ source, compile, save, disabled, n }: Props & { n: Study }) {
  const [node, select] = useState(''),
    [note, tell] = useState('')
  const { spec } = n
  const current = n.nodes.find((q) => q.id === node) ?? n.nodes[0]
  const pipe = n.pipes.find((p) => p.from === current?.id)
  const blocked = spec.blocked ?? []
  function apply(next: Study['spec']) {
    const sep = source.includes('\r\n') ? '\r\n' : '\n',
      lines = source.split(sep)
    lines[n.line - 1] = '// @stormwater ' + JSON.stringify(next)
    const text = lines.join(sep),
      check = compile(text)
    if (!check.success) {
      tell(check.diagnostics[0]!.message)
      return
    }
    tell('')
    if (text !== source) save(text)
  }
  return (
    <>
      <div id="storm-summary">
        {[
          [t('Primary', 'Principal'), n.primaryM2, '#116798'],
          [t('Overflow', 'Emergência'), n.overflowM2, '#a3580a'],
          [t('Unserved', 'Sem saída'), n.unservedM2, '#b53425'],
        ].map(([label, area, color]) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              borderLeft: '4px solid ' + color,
              padding: '4px 8px',
              marginBottom: 3,
              background: '#f3f6f7',
            }}
          >
            {label}
            <b>{Number(area).toFixed(2)} m²</b>
          </div>
        ))}
      </div>
      {n.routes.map((r) => (
        <div key={r.inlet}>
          <strong>
            {r.inlet} · {r.areaM2} m²
          </strong>
          <div style={{ color: r.primary.ok ? '#116798' : '#b53425' }}>
            {r.primary.path.join(' → ')}
          </div>
          {r.overflow && (
            <div style={{ color: r.overflow.ok ? '#a3580a' : '#b53425' }}>
              {r.overflow.path.join(' → ')}
            </div>
          )}
        </div>
      ))}
      {n.issues.map((q) => (
        <strong style={{ color: '#ae391c' }} key={q.code + q.at}>
          {labels[q.code]} · {q.at}
        </strong>
      ))}
      {current && (
        <>
          <label>
            {t('Node', 'Nó')}
            <select id="storm-node" value={current.id} onChange={(e) => select(e.target.value)}>
              {n.nodes.map((q) => (
                <option key={q.id}>{q.id}</option>
              ))}
            </select>
          </label>
          <button
            disabled={disabled}
            id="storm-block"
            onClick={() =>
              apply({
                ...spec,
                blocked: blocked.includes(current.id)
                  ? blocked.filter((id) => id !== current.id)
                  : [...blocked, current.id],
              })
            }
          >
            {blocked.includes(current.id)
              ? t('Clear blockage', 'Desobstruir')
              : t('Simulate blockage', 'Simular obstrução')}{' '}
            · {current.id}
          </button>
          {pipe && (
            <small>
              {pipe.from} → {pipe.to} · {pipe.lengthM.toFixed(2)} m ·{' '}
              {pipe.slopePercent === null
                ? t('Vertical', 'Vertical')
                : pipe.slopePercent.toFixed(2) + '%'}
            </small>
          )}
        </>
      )}
      <form
        key={current?.id + JSON.stringify(spec)}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          apply({
            ...spec,
            rain: data.get('rain') === '' ? undefined : Number(data.get('rain')),
            nodes: spec.nodes.map((q) =>
              q[0] === current?.id
                ? ([
                    q[0],
                    q[1],
                    q[2],
                    q[3],
                    Number(data.get('z')),
                    ...(q[5] === undefined ? [] : [q[5]]),
                  ] as Study['spec']['nodes'][number])
                : q,
            ),
            links: spec.links.map((q) =>
              q[0] === current?.id ? [q[0], q[1], Number(data.get('mm'))] : q,
            ),
          })
        }}
      >
        <div className="study-grid">
          {current && current.kind !== 'inlet' && (
            <label>
              {t('Height', 'Cota')} · mm
              <input name="z" id="storm-z" required type="number" defaultValue={current.point[2]} />
            </label>
          )}
          {pipe && (
            <label>
              Ø · mm
              <input name="mm" type="number" min="10" max="3000" required defaultValue={pipe.mm} />
            </label>
          )}
          <label>
            {t('Rain', 'Chuva')} · mm/h
            <input
              name="rain"
              id="storm-rain"
              type="number"
              min="0"
              step="any"
              defaultValue={spec.rain}
            />
          </label>
        </div>
        <button id="storm-apply" disabled={disabled}>
          {t('Apply scenario', 'Aplicar cenário')}
        </button>
      </form>
      {note && <p role="status">{note}</p>}
      {n.outfalls.map((q) => (
        <div key={q.id}>
          <b>{q.id}</b> · {q.areaM2} m²{' '}
          {q.rainLitresPerSecond !== null ? ' · ' + q.rainLitresPerSecond.toFixed(3) + ' L/s' : ''}
        </div>
      ))}
      <small>
        {t(
          'Potential rainfall only. No pipe sizing or overflow capacity check.',
          'Precipitação potencial. Sem dimensionamento ou verificação de capacidade.',
        )}
      </small>
    </>
  )
}
