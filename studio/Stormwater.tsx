import { networkText, replaceRouting } from '../sdk/native-routing'
import { RouteFields, RouteReview } from './RouteReview'
import type { RouteMode } from '../sdk/model'
import { assemblySheet, boxSections, sectionDXF } from '../sdk/sections'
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
  raisedOutlet: t('Outlet above inlet', 'Saída acima da entrada'),
  frameConflict: t('Structural conflict', 'Conflito estrutural'),
  pipeConflict: t('Unconnected pipe crossing', 'Interferência com tubo sem ligação'),
  boxConflict: t('Chamber overlap', 'Sobreposição de caixas'),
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
          'Open Stormwater.arq or add stormwater to the project.',
          'Abra Stormwater.arq ou adicione stormwater ao projeto.',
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
function Editor({ model, source, compile, save, disabled, n }: Props & { n: Study }) {
  const [node, select] = useState(n.boxes[0]?.id ?? ''),
    [note, tell] = useState('')
  const { spec } = n
  const current = n.nodes.find((q) => q.id === node) ?? n.nodes[0]
  const pipe = n.pipes.find((p) => p.from === current?.id)
  const detail = n.boxes.find((b) => b.id === current?.id)
  const blocked = spec.blocked ?? []
  const native = model.routingMm?.networks.find((q) => q.roof === spec.roof)
  function apply(next: Study['spec'], data?: FormData) {
    const sep = source.includes('\r\n') ? '\r\n' : '\n'
    const lines = source.split(sep)
    let text: string
    if (native) {
      const updated = native.pipes.map((r) =>
        !data || r.from !== current?.id
          ? r
          : {
              ...r,
              mode: String(data.get('mount')) as RouteMode,
              host: data.get('host')?.toString() || null,
              clearance: Number(data.get('clearance')),
            },
      )
      text = replaceRouting(source, 'stormwater', spec.roof, networkText(next, updated))
    } else {
      lines[n.line - 1] = '// @stormwater ' + JSON.stringify(next)
      text = lines.join(sep)
    }
    const check = compile(text)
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
      {native && <RouteReview model={model} n={n} from={current?.id ?? ''} select={select} />}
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
          {detail && (
            <div data-box={detail.id}>
              <strong>
                {detail.kind === 'gully'
                  ? t('Grated gully', 'Sumidouro com grelha')
                  : detail.kind === 'trap'
                    ? t('Silt trap', 'Caixa de retenção de sedimentos')
                    : t('Inspection chamber', 'Caixa de visita')}
              </strong>
              <p>
                {t('Outlet invert', 'Soleira de saída')} · {detail.outlet} mm
              </p>
              <p>
                {t('Sump', 'Depósito')} · {detail.sump} mm · {detail.storageL} L
              </p>
              {detail.kind === 'gully' && (
                <p>
                  {detail.spec.basin} ·{' '}
                  {Number((detail.spec.areaM2! * detail.spec.coefficient!).toFixed(4))} m²{' '}
                  {t('effective', 'efetivos')}
                </p>
              )}
              {boxSections(model, n, detail).map((sheet) => (
                <details key={sheet.target}>
                  <summary>
                    {t('Section', 'Corte')} · {sheet.axis}{' '}
                    {sheet.target.endsWith('/top')
                      ? t('Upper', 'Superior')
                      : sheet.target.endsWith('/base')
                        ? t('Lower', 'Inferior')
                        : ''}
                  </summary>
                  <img
                    alt={sheet.target}
                    style={{ width: '100%' }}
                    src={
                      'data:image/svg+xml;charset=utf-8,' +
                      encodeURIComponent(assemblySheet(sheet, 5))
                    }
                  />
                  {([5, 10] as const).map((k) => (
                    <a
                      key={k}
                      download={sheet.target.replaceAll('/', '-') + '-1-' + k + '.svg'}
                      href={
                        'data:image/svg+xml;charset=utf-8,' +
                        encodeURIComponent(assemblySheet(sheet, k))
                      }
                    >
                      {' '}
                      SVG 1:{k}{' '}
                    </a>
                  ))}
                  <a
                    download={sheet.target.replaceAll('/', '-') + '.dxf'}
                    href={'data:application/dxf,' + encodeURIComponent(sectionDXF(sheet))}
                  >
                    {' '}
                    DXF{' '}
                  </a>
                </details>
              ))}
            </div>
          )}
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
        key={current?.id + JSON.stringify(spec) + JSON.stringify(native)}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          apply(
            {
              ...spec,
              ...(detail
                ? {
                    boxes: spec.boxes!.map((b) =>
                      b.node !== detail.id
                        ? b
                        : {
                            ...b,
                            size: Number(data.get('size')),
                            wall: Number(data.get('wall')),
                            rim: Number(data.get('rim')),
                            bottom: Number(data.get('bottom')),
                            inverts: Object.fromEntries(
                              Object.keys(b.inverts).map((k) => [k, Number(data.get('port-' + k))]),
                            ),
                            ...(detail.kind === 'gully'
                              ? {
                                  areaM2: Number(data.get('areaM2')),
                                  coefficient: Number(data.get('coefficient')),
                                }
                              : {}),
                          },
                    ),
                  }
                : {}),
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
            },
            data,
          )
        }}
      >
        {pipe?.installation && <RouteFields model={model} run={pipe.installation} />}
        <div className="study-grid">
          {detail && (
            <>
              {(
                [
                  ['size', t('Outer width', 'Largura exterior')],
                  ['wall', t('Wall and base', 'Parede e base')],
                  ['rim', t('Rim', 'Cota superior')],
                  ['bottom', t('Base underside', 'Base inferior')],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  {label} · mm
                  <input name={k} type="number" required defaultValue={detail.spec[k]} />
                </label>
              ))}
              {Object.entries(detail.spec.inverts).map(([k, v]) => (
                <label key={k}>
                  {t('Inlet invert', 'Soleira de entrada')} {k} · mm
                  <input name={'port-' + k} type="number" required defaultValue={v} />
                </label>
              ))}
              {detail.kind === 'gully' && (
                <>
                  <label>
                    {t('Surface area', 'Área exterior')} · m²
                    <input
                      name="areaM2"
                      type="number"
                      step="any"
                      required
                      defaultValue={detail.spec.areaM2}
                    />
                  </label>
                  <label>
                    {t('Runoff coefficient', 'Coeficiente de escoamento')}
                    <input
                      name="coefficient"
                      type="number"
                      step="any"
                      min={0}
                      max={1}
                      required
                      defaultValue={detail.spec.coefficient}
                    />
                  </label>
                </>
              )}
            </>
          )}
          {current && current.kind !== 'inlet' && (
            <label>
              {detail ? t('Outlet axis', 'Eixo de saída') : t('Height', 'Cota')} · mm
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
