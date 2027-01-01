import { useState, type FormEvent } from 'react'
import { feiraPack, pdmLabels, type FeiraReport } from '../sdk/feira.js'
import {
  municipalEdit,
  municipalPacks,
  localFields,
  type MunicipalEvidence,
  type PackId,
} from '../sdk/municipal'
import type { Planning } from '../sdk/planning'
import type { TextEdit } from '../sdk/room-edit.js'
import { t } from '../web/locale'
function isFeira(r: NonNullable<Planning['municipal']>): r is FeiraReport {
  return r.evidence.pack === feiraPack.id
}
type Props = {
  report: Planning['municipal']
  source: string
  commit: (s: string, edits: TextEdit[]) => void
  edgeCount: number
}
export function Feira({ report, source, commit, edgeCount }: Props) {
  const [error, setError] = useState('')
  const e = report?.evidence
  const [id, selectPack] = useState<PackId>(e?.pack ?? feiraPack.id)
  const [zone, setZone] = useState(e?.zone ?? '')
  const pack = municipalPacks[id]
  const current = e?.pack === id ? e : undefined
  const values: Record<string, unknown> = { ...current }
  const labels: Record<string, string> = {
    excludedM2: 'Exclusões da área bruta total (m²)',
    facadeHeightM: 'Altura regulamentar da fachada (m)',
    bodyM: 'Maior corpo contínuo (m)',
    imperviousM2: 'Área de impermeabilização segundo o PDM (m²)',
    upperHeightM: 'Altura para o afastamento (m)',
    upperSetbackM: 'Afastamento mínimo dos pisos superiores (m)',
  }
  function write(value: MunicipalEvidence | null) {
    try {
      commit(source, [municipalEdit(source, value)])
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
          : ['publicEdge', 'facadeM'].includes(key) || Object.hasOwn(labels, key)
            ? Number(v)
            : v
    }
    write({ pack: id, ...record } as MunicipalEvidence)
  }
  function select(name: string, label: string, choices: Record<string, string>) {
    return (
      <label>
        {label}
        <select
          name={name}
          defaultValue={String(values[name] ?? '')}
          onChange={name === 'zone' ? (ev) => setZone(ev.target.value) : undefined}
        >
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
  const zones = Object.fromEntries(Object.entries(pack.zones).map(([k, z]) => [k, z.name]))
  const edges = Object.fromEntries(
    Array.from({ length: edgeCount }, (_, i) => [String(i + 1), 'Aresta ' + (i + 1)]),
  )
  return (
    <section className="feira">
      {report && (
        <>
          <strong>{report.pack.municipality} · PDM</strong>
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
          {isFeira(report) && 'grossAllM2' in report && (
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
      <details data-municipal>
        <summary>
          {report ? 'Editar enquadramento' : t('Add municipal plan', 'Adicionar PDM municipal')}
        </summary>
        <label>
          Município do PDM
          <select
            name="pdm-pack"
            value={id}
            onChange={(ev) => {
              const next = ev.target.value as PackId
              selectPack(next)
              setZone(e?.pack === next ? (e.zone ?? '') : '')
            }}
          >
            {Object.values(municipalPacks).map((item) => (
              <option key={item.id} value={item.id}>
                {item.municipality}
              </option>
            ))}
          </select>
        </label>
        <form onSubmit={save} key={id}>
          <small>
            Confirmar a carta de qualificação do solo e as condicionantes. Não deduzir a zona pela
            morada.
          </small>
          {select('mode', 'Origem', { simulation: 'Simulação', documented: 'Carta consultada' })}
          <label>
            Referência da carta ou cenário
            <input
              name="mapReference"
              defaultValue={current?.mapReference}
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
          {id === feiraPack.id ? (
            <>
              {select('land', 'Terreno', { lot: 'Lote', parcel: 'Parcela' })}
              {select('form', 'Tipologia', {
                detached: 'Isolada',
                semi: 'Geminada',
                row: 'Em banda',
              })}
              {select('publicEdge', 'Frente pública completa', edges)}
              <label>
                Maior fachada (m)
                <input
                  name="facadeM"
                  type="number"
                  min="0.001"
                  step="any"
                  defaultValue={String(values.facadeM ?? '')}
                />
              </label>
              {select('datumZero', 'Soleira à cota zero', { true: 'Sim', false: 'Não' })}
              <label>
                Exclusões do art. 30.º, n.º 7 (m²)
                <input
                  name="excludedM2"
                  type="number"
                  min="0"
                  step="any"
                  defaultValue={String(values.excludedM2 ?? '')}
                />
              </label>
              <small>
                Incluir apenas áreas já contabilizadas. Indicar zero se não houver exclusões. Rever
                após cada alteração.
              </small>
            </>
          ) : (
            <>
              {select(
                'datumZero',
                id === 'PT.OVR.2024'
                  ? 'Pisos contados desde a soleira a zero'
                  : 'Cota zero e pisos coincidem com o critério municipal',
                { true: 'Sim', false: 'Não' },
              )}
              <div key={zone}>
                {localFields(id, zone).map((field) => (
                  <label key={field}>
                    {labels[field]}
                    <input
                      type="number"
                      step="any"
                      min="0"
                      name={field}
                      defaultValue={String(values[field] ?? '')}
                    />
                  </label>
                ))}
              </div>
              <small>
                Indique zero para exclusões nulas. Confirme caves, alinhamentos, condicionantes,
                dominância e eventuais regimes especiais.
              </small>
            </>
          )}
          <button data-apply-pdm>Aplicar PDM ao rascunho</button>
          {report && (
            <button type="button" onClick={() => write(null)}>
              Remover PDM
            </button>
          )}
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      <small>
        <a target="_blank" rel="noreferrer" href={pack.source}>
          Regulamento ↗
        </a>{' '}
        ·{' '}
        <a target="_blank" rel="noreferrer" href={pack.maps}>
          Documentação ↗
        </a>{' '}
        · v{pack.version}
        <br />
        {pack.instrument} · {pack.checkedOn}
      </small>
    </section>
  )
}
