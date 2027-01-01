import { drainText, replaceRouting } from '../sdk/native-routing'
import { useState } from 'react'
import { t } from '../web/locale'
import { drainage } from '../sdk/drainage'
import { runs } from '../sdk/membranes'
import type { Model, Result } from '../sdk/model'
const warnings = {
  flat: t('Flat surface', 'Superfície sem pendente'),
  reverse: t('Backfall', 'Pendente invertida'),
  levelGutter: t('Level gutter', 'Caleira sem pendente'),
  noOutlet: t('No outlet', 'Sem ralo'),
  missedLow: t('Outlet misses low point', 'Ralo fora do ponto baixo'),
  gap: t('Membrane gap', 'Interrupção da membrana'),
  lap: t('Short lap', 'Sobreposição curta'),
  edge: t('Edge inside wall', 'Remate dentro da parede'),
}
const fields = {
  slope: t('Roof %', 'Cobertura %'),
  gutterSlope: t('Gutter %', 'Caleira %'),
  low: t('Low point', 'Ponto baixo'),
  outlet: t('Outlet', 'Ralo'),
  width: t('Gutter width', 'Largura'),
  diameter: t('Pipe Ø', 'Tubo Ø'),
  discharge: t('Discharge Z', 'Cota de saída'),
}
type Props = {
  model: Model
  source: string
  compile: (s: string) => Result
  save: (s: string) => void
  disabled: boolean
}
export function Drainage(props: Props) {
  const roofs = runs(props.model).filter((r) => r.role === 'roof' && r.path.length === 2)
  const [id, set] = useState('')
  const r = roofs.find((q) => q.id === id) ?? roofs[0]
  if (!r)
    return (
      <section>
        {t(
          'Create a straight roof path in Waterproofing first.',
          'Crie primeiro um percurso de cobertura reto em Impermeabilização.',
        )}
      </section>
    )
  return (
    <section className="membranes">
      <label>
        {t('Roof membrane', 'Membrana de cobertura')}
        <select value={r.id} onChange={(e) => set(e.target.value)}>
          {roofs.map((q) => (
            <option key={q.id}>{q.id}</option>
          ))}
        </select>
      </label>
      <Editor key={r.id + props.source} {...props} roof={r.id} range={r.range!} />
    </section>
  )
}
function Editor({
  model,
  source,
  compile,
  save,
  disabled,
  roof,
  range: [a, b],
}: Props & { roof: string; range: [number, number] }) {
  const d = drainage(model).find((q) => q.roof === roof)
  const mid = Math.round((a + b) / 2)
  const [note, tell] = useState('')
  const x = (station: number) => 12 + (276 * (station - a)) / (b - a)
  const y = (station: number) =>
    d?.gutterSlope ? 69 - (32 * Math.abs(station - d.low)) / Math.max(b - d.low, d.low - a) : 50
  function apply(data: FormData | null) {
    try {
      const eol = source.includes('\r\n') ? '\r\n' : '\n',
        lines = source.split(eol)
      const native = model.routingMm?.sheets.some((s) => s.id === roof)
      let edited: string | undefined
      if (data) {
        const spec = Object.fromEntries(
          Object.keys(fields).map((k) => [
            k,
            k === 'outlet' && data.get(k) === '' ? null : Number(data.get(k)),
          ]),
        )
        const line = '// @drainage ' + JSON.stringify({ roof, ...spec })
        if (native) {
          const block = drainText({ roof, ...spec } as Parameters<typeof drainText>[0])
          if (d) edited = replaceRouting(source, 'drainage', roof, block)
          else {
            const end = source
              .replace(/\/\/[^\r\n]*/g, (x) => ' '.repeat(x.length))
              .lastIndexOf('}')
            edited =
              source.slice(0, end) +
              eol +
              '  ' +
              block.replaceAll('\n', eol) +
              eol +
              source.slice(end)
          }
        } else if (d) lines[d.line - 1] = line
        else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, line)
      } else if (native && d) edited = replaceRouting(source, 'drainage', roof, '')
      else if (d) lines.splice(d.line - 1, 1)
      const next = edited ?? lines.join(eol),
        result = compile(next)
      if (!result.success) throw Error(result.diagnostics[0]?.message)
      save(next)
    } catch (e) {
      tell(String(e))
    }
  }
  return (
    <>
      {d && (
        <>
          <strong>
            {d.planM2.toFixed(2)} m² · {t('Fall', 'Desnível')} {d.fallMm.toFixed(1)} mm
          </strong>
          <svg
            viewBox="0 0 300 102"
            width="100%"
            role="img"
            aria-label={t('Gutter profile', 'Perfil da caleira')}
          >
            <rect width="300" height="102" fill="#ecf4f3" rx="8" />
            <path
              d={'M12 ' + y(a) + ' L' + x(d.low) + ' ' + y(d.low) + ' L288 ' + y(b)}
              fill="none"
              stroke="#246580"
              strokeWidth="4"
            />
            <circle
              cx={x(d.low)}
              cy={y(d.low)}
              r="5"
              fill={d.issues.length ? '#cf511e' : '#087b66'}
            />
            {d.outlet !== null && (
              <path
                d={'M' + x(d.outlet) + ' ' + y(d.outlet) + 'V92'}
                stroke="#163947"
                strokeWidth="6"
              />
            )}
            <text x="12" y="20" fontSize="12" fill="#234">
              {t('Gutter', 'Caleira')} · {d.gutterSlope}% · {b - a} mm
            </text>
          </svg>
          <small>
            {t('Schematic profile', 'Perfil esquemático')} · {t('Low Z', 'Cota baixa')}{' '}
            {d.lowZmm.toFixed(2)} mm
          </small>
          <div>
            {t('Gutter', 'Caleira')} {d.gutterM.toFixed(3)} m · {t('Pipe', 'Tubo')}{' '}
            {d.pipeM.toFixed(3)} m
          </div>
          {d.issues.length ? (
            d.issues.map((i) => (
              <strong style={{ color: '#a54113' }} key={i}>
                {warnings[i]}
                {i === 'missedLow' ? ' · +' + (d.outletZmm! - d.lowZmm).toFixed(2) + ' mm' : ''}
              </strong>
            ))
          ) : (
            <strong>{t('Path to outlet', 'Percurso até ao ralo')} ✓</strong>
          )}
        </>
      )}
      <small>
        {t('Stations', 'Estações')} {a}–{b} mm ·{' '}
        {t(
          'Leave outlet blank to remove it. Geometry only.',
          'Deixe o ralo vazio para o retirar. Apenas geometria.',
        )}
      </small>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply(new FormData(e.currentTarget))
        }}
      >
        <div className="study-grid">
          {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
            <label key={k}>
              {fields[k]}
              <input
                id={'drain-' + k}
                type="number"
                step="any"
                name={k}
                required={k !== 'outlet'}
                defaultValue={
                  d
                    ? (d[k] ?? '')
                    : {
                        slope: 2,
                        gutterSlope: 0.5,
                        low: mid,
                        outlet: mid,
                        width: 160,
                        diameter: 90,
                        discharge: 0,
                      }[k]
                }
              />
            </label>
          ))}
        </div>
        <button id="drain-apply" disabled={disabled}>
          {t('Apply drainage', 'Aplicar drenagem')}
        </button>
        {d && (
          <button type="button" disabled={disabled} onClick={() => apply(null)}>
            {t('Remove drainage', 'Remover drenagem')}
          </button>
        )}
        {note && <p role="status">{note}</p>}
      </form>
    </>
  )
}
