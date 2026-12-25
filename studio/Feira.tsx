import { useState, type FormEvent } from 'react'
import {
  feiraPack,
  feiraZones,
  pdmEdit,
  pdmLabels,
  type FeiraEvidence,
  type FeiraReport,
} from '../sdk/feira.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { t } from '../web/locale'
type Props = {
  report: FeiraReport | undefined
  source: string
  commit: (s: string, edits: TextEdit[]) => void
  edgeCount: number
}
export function Feira({ report, source, commit, edgeCount }: Props) {
  const [error, setError] = useState('')
  const e = report?.evidence
  function write(value: FeiraEvidence | null) {
    try {
      commit(source, [pdmEdit(source, value)])
    } catch (err) {
      setError(String(err))
    }
  }
  function save(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const record: Record<string, string | number | boolean> = {}
    for (const [key, raw] of new FormData(ev.currentTarget)) {
      const v = String(raw).trim()
      if (!v) continue
      record[key] =
        key === 'datumZero'
          ? v === 'true'
          : ['publicEdge', 'facadeM', 'excludedM2'].includes(key)
            ? Number(v)
            : v
    }
    write({ pack: feiraPack.id, ...record })
  }
  function select(name: keyof FeiraEvidence, label: string, choices: Record<string, string>) {
    return (
      <label>
        {label}
        <select name={name} defaultValue={String(e?.[name] ?? '')}>
          <option value="">Por confirmar</option>
          {Object.entries(choices).map(([v, s]) => (
            <option key={v} value={v}>
              {s}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const zones = Object.fromEntries(Object.entries(feiraZones).map(([k, z]) => [k, z.name]))
  const edges = Object.fromEntries(
    Array.from({ length: edgeCount }, (_, i) => [String(i + 1), 'Aresta ' + (i + 1)]),
  )
  return (
    <section className="feira">
      {report && (
        <>
          <strong>Santa Maria da Feira · PDM</strong>
          <small>
            {e?.mode === 'simulation'
              ? 'SIMULAÇÃO'
              : e?.mode === 'documented'
                ? 'Zoneamento declarado'
                : 'Origem por confirmar'}{' '}
            · {report.zone?.name ?? 'Zona por confirmar'}
          </small>
          {report.findings.map((f) => (
            <div key={f.key} data-check={f.key} className={'pdmRow ' + f.status}>
              <span>
                {f.label}
                <small>Art. {f.article}</small>
              </span>
              <span>
                {f.actual === null ? '—' : Number(f.actual.toFixed(5))}{' '}
                {f.limit !== null && (
                  <>
                    {f.comparison === 'max' ? 'máx.' : 'mín.'} {f.limit} {f.unit}
                  </>
                )}
                <small>{pdmLabels[f.status]}</small>
              </span>
              {f.note && <small>{f.note}</small>}
            </div>
          ))}
          {'grossAllM2' in report && (
            <small>
              Todos os pisos · {report.grossAllM2} m²
              <br />
              Área de referência pelo índice · {report.farBudgetM2} m²
              {report.farBalanceM2 !== null && (
                <>
                  <br />
                  <b className={report.farBalanceM2 < 0 ? 'fail' : 'pass'}>
                    {report.farBalanceM2 < 0 ? 'Excesso' : 'Saldo'} pelo índice ·{' '}
                    {Math.abs(report.farBalanceM2)} m²
                  </b>
                </>
              )}
            </small>
          )}
          <small>{e?.mapReference}</small>
          <small>
            Revisão técnica necessária. Sem localização automática ou validação de condicionantes.
          </small>
        </>
      )}
      <details>
        <summary>{report ? 'Editar enquadramento' : t('Add PDM · Santa Maria da Feira', 'Adicionar PDM · Santa Maria da Feira')}</summary>
        <form onSubmit={save}>
          <small>
            Confirmar a Planta de Ordenamento I e as condicionantes. Não deduzir a zona pela morada.
          </small>
          {select('mode', 'Origem', { simulation: 'Simulação', documented: 'Carta consultada' })}
          <label>
            Referência da carta ou cenário
            <input
              name="mapReference"
              defaultValue={e?.mapReference}
              placeholder="Folha, data, parcela"
            />
          </label>
          {select('zone', 'Solo urbano · zona', zones)}
          {select('context', 'Enquadramento', {
            standard: 'Moradia nova em regime geral',
            special: 'Outro regime ou uso',
          })}
          <small>
            Regime geral apenas para uma moradia unifamiliar, numa só zona, sem colmatação, frente
            consolidada ou regime especial.
          </small>
          {select('land', 'Terreno', { lot: 'Lote', parcel: 'Parcela' })}
          {select('form', 'Tipologia', { detached: 'Isolada', semi: 'Geminada', row: 'Em banda' })}
          {select('publicEdge', 'Frente pública completa', edges)}
          <label>
            Maior fachada (m)
            <input name="facadeM" type="number" min="0.001" step="any" defaultValue={e?.facadeM} />
          </label>
          {select('datumZero', 'Soleira à cota zero', { true: 'Sim', false: 'Não' })}
          <label>
            Exclusões do art. 30.º, n.º 7 (m²)
            <input
              name="excludedM2"
              type="number"
              min="0"
              step="any"
              defaultValue={e?.excludedM2}
            />
          </label>
          <small>
            Incluir apenas áreas já contabilizadas. Indicar zero se não houver exclusões. Rever após
            cada alteração.
          </small>
          <button>Guardar PDM</button>
          {report && (
            <button type="button" onClick={() => write(null)}>
              Remover PDM
            </button>
          )}
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      <small>
        <a target="_blank" rel="noreferrer" href={feiraPack.source}>
          Regulamento ↗
        </a>{' '}
        ·{' '}
        <a target="_blank" rel="noreferrer" href={feiraPack.maps}>
          Plantas ↗
        </a>{' '}
        · v{feiraPack.version}
        <br />
        Vigência desde {feiraPack.effectiveFrom}
      </small>
    </section>
  )
}
