import { useState } from 'react'
import { rainfall, periods } from '../sdk/rainfall'
import { stormwater } from '../sdk/stormwater'
import { catchments } from '../sdk/catchments'
import { t } from '../web/locale'
import type { Model, Result } from '../sdk/model'
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
const states = {
  over: t('Above capacity', 'Acima da capacidade'),
  within: t('Below or at capacity', 'Dentro da capacidade'),
  invalid: t('Review path', 'Rever percurso'),
  inactive: t('Inactive', 'Inativo'),
  missing: t('Missing data', 'Dados em falta'),
}
export function Rainfall(props: Props) {
  const list = stormwater(props.model)
  const [id, select] = useState('')
  const n = list.find((q) => q.spec.roof === id) ?? list[0]
  if (!n)
    return (
      <section>
        {t(
          'Open Rainfall.arq or add a stormwater network.',
          'Abra Rainfall.arq ou adicione uma rede pluvial.',
        )}
      </section>
    )
  return (
    <section className="membranes">
      <label>
        {t('Network', 'Rede')}
        <select value={n.spec.roof} onChange={(e) => select(e.target.value)}>
          {list.map((q) => (
            <option key={q.spec.roof}>{q.spec.roof}</option>
          ))}
        </select>
      </label>
      <Editor key={n.spec.roof} {...props} n={n} />
    </section>
  )
}
function Editor({
  model,
  source,
  compile,
  save,
  disabled,
  n,
}: Props & { n: ReturnType<typeof stormwater>[number] }) {
  const roof = n.spec.roof,
    c = catchments(model).find((q) => q.spec.id === roof)!
  const r = rainfall(model).find((q) => q.spec.roof === roof)
  const spec = r?.spec
  const [id, pick] = useState(''),
    [note, tell] = useState('')
  const p =
    n.pipes.find((q) => q.from === id) ??
    n.pipes.find((q) => r?.pipes.some((w) => w.from === q.from && w.status === 'over')) ??
    n.pipes[0]
  const row = r?.pipes.find((q) => q.from === p?.from)
  const [face, choose] = useState(0)
  const index = c.planes[face] ? face : 0
  function apply(data: FormData) {
    try {
      const value = (key: string) =>
        data.get(key) === '' || !data.has(key) ? undefined : Number(data.get(key))
      const region = data.get('region'),
        manual = region === 'manual'
      const bore = { ...spec?.bore },
        coefficients = { ...spec?.coefficients }
      if (p) {
        const mm = value('bore')
        if (mm === undefined) delete bore[p.from]
        else bore[p.from] = mm
      }
      const coeff = value('coefficient') ?? 1
      if (coeff === 1) delete coefficients[index]
      else coefficients[index] = coeff
      const next = {
        roof,
        location: data.get('location'),
        region,
        minutes: value('minutes'),
        years: value('years'),
        ...(manual ? { intensity: value('intensity'), source: data.get('source') } : {}),
        bore,
        coefficients,
        manning: value('manning'),
        kMm: value('kMm'),
        fill: value('fill'),
      }
      const sep = source.includes('\r\n') ? '\r\n' : '\n',
        lines = source.split(sep),
        text = '// @rainfall ' + JSON.stringify(next)
      if (r) lines[r.line - 1] = text
      else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, text)
      const s = lines.join(sep),
        result = compile(s)
      if (!result.success) throw Error(result.diagnostics[0]?.message)
      tell('')
      if (p) pick(p.from)
      if (s !== source) save(s)
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <>
      {r && (
        <>
          <strong id="rain-total">
            {r.mmH.toFixed(2)} mm/h · {r.totalLs.toFixed(3)} L/s
          </strong>
          <small>
            {r.effectiveM2.toFixed(2)} m² · {t('Unserved', 'Sem saída')} {r.unservedLs.toFixed(3)}{' '}
            L/s
          </small>
          {r.warnings.includes('networkReview') && (
            <strong>{t('Review stormwater network', 'Rever rede pluvial')}</strong>
          )}
          {r.warnings.includes('exploratory') && (
            <small>{t('Exploratory assumptions', 'Pressupostos exploratórios')}</small>
          )}
        </>
      )}
      {p && (
        <label>
          {t('Pipe', 'Troço')}
          <select id="rain-pipe" value={p.from} onChange={(e) => pick(e.target.value)}>
            {n.pipes.map((q, i) => (
              <option value={q.from} key={q.from}>
                {q.from} → {q.to} {r ? '· ' + states[r.pipes[i]!.status] : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {row && (
        <div
          id="rain-check"
          style={{
            padding: 9,
            borderRadius: 6,
            background:
              row.status === 'over' ? '#ffede3' : row.status === 'within' ? '#deeee9' : '#f1efe6',
          }}
        >
          <strong>
            {states[row.status]}{' '}
            {row.utilization !== null ? Math.round(row.utilization * 100) + '%' : ''}
          </strong>
          <div>
            {row.demandLs.toFixed(3)} / {row.capacityLs?.toFixed(3) ?? '—'} L/s
          </div>
          <small>
            {row.method} · Ø {t('theoretical', 'teórico')} {row.requiredBoreMm ?? '—'} mm
          </small>
        </div>
      )}
      <form
        key={JSON.stringify(spec)}
        onSubmit={(e) => {
          e.preventDefault()
          apply(new FormData(e.currentTarget))
        }}
      >
        <div className="study-grid">
          {p && (
            <label>
              Ø int. mm
              <input
                key={p.from}
                id="rain-bore"
                name="bore"
                type="number"
                step="any"
                min="1"
                max={p.mm}
                defaultValue={spec?.bore?.[p.from]}
              />
            </label>
          )}
          <label>
            {t('Region', 'Região')}
            <select name="region" id="rain-region" required defaultValue={spec?.region ?? ''}>
              <option value="">—</option>
              {['A', 'B', 'C', 'manual'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Return · years', 'Retorno · anos')}
            <select name="years" id="rain-years" defaultValue={spec?.years ?? 10}>
              {[...new Set<number>([...periods, spec?.years ?? 10])].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Duration', 'Duração')} · min
            <input
              name="minutes"
              type="number"
              min="5"
              max="120"
              step="any"
              required
              defaultValue={spec?.minutes ?? 5}
            />
          </label>
        </div>
        <label>
          {t('Location', 'Local')}
          <input name="location" required defaultValue={spec?.location} />
        </label>
        <small>
          {t(
            'Confirm region independently. Manual mode requires intensity and source below.',
            'Confirme a região. No modo manual, indique a intensidade e a fonte abaixo.',
          )}
        </small>
        <details open={spec?.region === 'manual'}>
          <summary>{t('Manual rainfall', 'Chuva manual')}</summary>
          <label>
            mm/h
            <input type="number" name="intensity" step="any" defaultValue={spec?.intensity} />
          </label>
          <label>
            {t('Source', 'Fonte')}
            <input name="source" defaultValue={spec?.source} />
          </label>
        </details>
        <details>
          <summary>{t('Surfaces and roughness', 'Superfícies e rugosidade')}</summary>
          <div className="study-grid">
            <label>
              Face
              <select value={index} onChange={(e) => choose(Number(e.target.value))}>
                {c.planes.map((q) => (
                  <option key={q.face}>{q.face}</option>
                ))}
              </select>
            </label>
            <label>
              C · 0–1
              <input
                key={index}
                name="coefficient"
                type="number"
                step="any"
                min="0"
                max="1"
                defaultValue={spec?.coefficients?.[index] ?? 1}
              />
            </label>
            <label>
              Manning n
              <input name="manning" type="number" step="any" defaultValue={spec?.manning} />
            </label>
            <label>
              kB · mm
              <input name="kMm" type="number" step="any" defaultValue={spec?.kMm} />
            </label>
            <label>
              {t('Filling', 'Ocupação')} f
              <input name="fill" type="number" step="any" defaultValue={spec?.fill} />
            </label>
          </div>
        </details>
        <button id="rain-apply" disabled={disabled}>
          {t('Apply scenario', 'Aplicar cenário')}
        </button>
        {note && <p role="status">{note}</p>}
      </form>
      {r && r.comparison.length > 0 && (
        <div>
          <strong>{t('Return periods', 'Períodos de retorno')} · mm/h</strong>
          {r.comparison.map((q) => (
            <div
              key={q.years}
              style={{
                display: 'grid',
                gridTemplateColumns: '38px 1fr 54px',
                gap: 6,
                alignItems: 'center',
                marginTop: 4,
              }}
            >
              <span>{q.years} a</span>
              <span
                style={{
                  height: 7,
                  background: q.years === r.spec.years ? '#087e73' : '#a7c7d4',
                  width: (q.mmH / r.comparison.at(-1)!.mmH) * 100 + '%',
                }}
              />
              {q.mmH.toFixed(2)}
            </div>
          ))}
        </div>
      )}
      <small>
        {t(
          'Screening only. Check head, fittings, inlet and downstream limits.',
          'Pré-verificação. Confirmar carga, acessórios, entradas e condições a jusante.',
        )}
      </small>
    </>
  )
}
