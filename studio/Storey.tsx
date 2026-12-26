import { Issues } from './Issues'
import { useEffect, useRef, useState } from 'react'
import type {
  StoreyProposal,
  StoreyRow,
  BuildingProposal,
  AdjacentProposal,
  AdjacentRequest,
} from '../sdk/storey.js'
import type { IFCWallCandidate } from '../sdk/selective.js'
import type { ReferenceGroup } from '../web/view.js'
import { t } from '../web/locale'
import Worker from './storey-worker?worker&inline'
import wasm from '../arqon.wasm?url'

const label = (s: StoreyRow['status']) =>
  ({
    proposed: t('Proposed', 'Proposta'),
    blocked: t('Blocked', 'Bloqueada'),
    diverged: t('Local difference', 'Diferença local'),
    unsupported: t('Reference only', 'Só referência'),
    excluded: t('Excluded', 'Excluída'),
    matched: t('Matched', 'Verificada'),
  })[s]
const unresolved = (r: StoreyRow) => r.status !== 'proposed' && r.status !== 'matched'
export function Storey({
  focus,
  compile,
  source,
  reasons,
  groups,
  catalog,
  names,
  initial,
  close,
  apply,
  inspect,
}: {
  focus: import('../web/view').ViewerHandle['focusIssue']
  compile: (source: string) => import('../sdk/model').Result
  reasons: Record<string, string>
  source: string
  groups: ReferenceGroup[]
  catalog: IFCWallCandidate[]
  names: string[]
  initial: string
  close: () => void
  apply: (proposal: StoreyProposal) => void
  inspect: (floor: string, ids: string[]) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const levels = names.filter((_, i) => groups.some((g) => g.kind === 'Wall' && g.level === i))
  const [floor, setFloor] = useState(levels.includes(initial) ? initial : (levels[0] ?? ''))
  const [range, mode] = useState('one')
  const pair = range !== 'one'
  const building = range === 'building'
  const [priority, prefer] = useState<NonNullable<AdjacentRequest['priority']>>('volume')
  const above = names[names.indexOf(floor) + 1]
  const [interleave, interleaveFloors] = useState(false)
  const [allow, setAllow] = useState(false)
  const [exclude, setExclude] = useState<string[]>([])
  const [error, setError] = useState('')
  const [query, filter] = useState('')
  const [scope, setScope] = useState('all')
  const [proposal, setProposal] = useState<StoreyProposal | AdjacentProposal | BuildingProposal>()
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (!floor) return
    const level = names.indexOf(floor)
    function inventory(level: number) {
      const candidates = catalog.filter((c) => c.level === level)
      return {
        floor: names[level]!,
        wallIds: groups.filter((g) => g.level === level && g.kind === 'Wall').flatMap((g) => g.ids),
        catalog: candidates,
        allowClearance: allow && !(building && interleave),
        interleaved: building && interleave,
        exclude: exclude.filter((id) => candidates.some((c) => c.guid === id)),
        unsupportedReasons: reasons,
      }
    }
    const request = building
      ? { floors: names.map((_, i) => inventory(i)), priority }
      : pair
        ? { lower: inventory(level), upper: inventory(level + 1), priority }
        : inventory(level)
    const worker = new Worker()
    const timer = setTimeout(
      () => {
        worker.terminate()
        setError(t('Timed out. Try a smaller IFC.', 'Tempo esgotado. Tente um IFC menor.'))
      },
      building ? 360000 : 120000,
    )
    function stop() {
      clearTimeout(timer)
      worker.terminate()
    }
    worker.onerror = () => {
      stop()
      setError(t('Storey analysis failed', 'Falha na análise do piso'))
    }
    worker.onmessage = ({
      data,
    }: {
      data: { result?: StoreyProposal | AdjacentProposal | BuildingProposal; error?: string }
    }) => {
      stop()
      if (data.result) setProposal(data.result)
      else setError(data.error ?? 'IFC error')
    }
    worker.postMessage({ source, request, wasm: new URL(wasm, document.baseURI).href })
    return stop
  }, [source, groups, catalog, floor, allow, interleave, exclude, range, priority])
  function reset() {
    setProposal(undefined)
    setError('')
  }
  const report = proposal?.report
  const combined = report && 'alternatives' in report ? report : null
  const pending = report?.rows.filter(unresolved) ?? []
  const rows =
    report?.rows
      .filter(
        (r) =>
          (scope === 'all' || (scope === 'review' ? unresolved(r) : r.status === scope)) &&
          r.guid.toLowerCase().includes(query.trim().toLowerCase()),
      )
      .sort((a, b) => Number(b.status === 'blocked') - Number(a.status === 'blocked')) ?? []
  function save() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    )
    a.download = building
      ? 'Building.json'
      : floor + (combined ? '-' + combined.upper : '') + '-review.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="space-study storey-review"
      aria-label={t('Reconcile storey', 'Reconciliar piso')}
    >
      <div className="tools">
        <h2>{t('Reconcile storey', 'Reconciliar piso')}</h2>
        <select
          aria-label={t('Storey', 'Piso')}
          value={floor}
          disabled={building}
          onChange={(e) => {
            reset()
            mode('one')
            setFloor(e.target.value)
            setExclude([])
            filter('')
            setScope('all')
            setAllow(false)
          }}
        >
          {levels.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        {names.length > 1 && (
          <select
            aria-label={t('Review range', 'Âmbito da análise')}
            value={range}
            onChange={(e) => {
              reset()
              mode(e.target.value)
              setExclude([])
              prefer('volume')
            }}
          >
            <option value="one">{t('Single storey', 'Um piso')}</option>
            {above && levels.includes(above) && (
              <option value="pair">
                {floor} + {above}
              </option>
            )}
            <option value="building">{t('Whole building', 'Edifício completo')}</option>
          </select>
        )}
        {pair && (
          <select
            aria-label={t('Priority', 'Prioridade')}
            value={priority}
            onChange={(e) => {
              reset()
              prefer(e.target.value as typeof priority)
            }}
          >
            <option value="volume">{t('Larger matched volume', 'Maior volume verificado')}</option>
            <option value="lower">{t('Lower first', 'Inferior primeiro')}</option>
            <option value="upper">{t('Upper first', 'Superior primeiro')}</option>
          </select>
        )}
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      {!floor ? (
        <p>{t('No reference walls', 'Sem paredes de referência')}</p>
      ) : (
        <>
          <p>
            {t(
              'Walls are tested together, largest net volume first. Exclude a conflicting neighbour to try a different combination. Existing walls stay in place.',
              'Paredes verificadas em conjunto, por volume líquido decrescente. Exclua uma parede vizinha para testar outra combinação. As paredes existentes são mantidas.',
            )}
          </p>
          {building && (
            <label>
              <input
                type="checkbox"
                checked={interleave}
                onChange={(e) => {
                  reset()
                  interleaveFloors(e.target.checked)
                  setAllow(false)
                }}
              />
              {t(
                'Check overlapping storey ranges by wall footprint',
                'Verificar sobreposição de pisos pela implantação das paredes',
              )}
            </label>
          )}
          <label>
            <input
              disabled={building && interleave}
              type="checkbox"
              checked={allow}
              onChange={(e) => {
                reset()
                setAllow(e.target.checked)
              }}
            />
            {t(
              'Preview lower floor height adjustment',
              'Pré-visualizar ajuste da altura do piso inferior',
            )}
          </label>
          {error && <p role="alert">{error}</p>}
          {!proposal && !error && <progress />}
          {proposal && report && (
            <>
              <div className="storey-stats">
                {[
                  [report.inventory, t('IFC walls', 'Paredes IFC')],
                  [report.candidates, t('Candidates', 'Candidatas')],
                  [report.proposed, t('Proposed', 'Propostas')],
                  [report.matched, t('Matched', 'Verificadas')],
                  [report.unresolved, t('Review', 'Rever')],
                ].map(([n, k]) => (
                  <div key={k}>
                    <strong>{n}</strong>
                    {k}
                  </div>
                ))}
              </div>
              {combined && (
                <div className="pair-summary">
                  {building && (
                    <b>
                      {t('Wall coverage', 'Cobertura das paredes')} ·{' '}
                      {combined.coveragePercent.toFixed(1)}%
                    </b>
                  )}
                  {combined.reports.map((r) => (
                    <div key={r.floor}>
                      <b>{r.floor}</b> · {r.proposed + r.matched} / {r.inventory} ·{' '}
                      {r.authoredM3.toFixed(5)} m³
                    </div>
                  ))}
                  {combined.alternatives.map((a) => (
                    <div key={a.order}>
                      {a.order === combined.order ? '✓ ' : ''}
                      {a.order === 'lower'
                        ? t('Lower first', 'Inferior primeiro')
                        : t('Upper first', 'Superior primeiro')}{' '}
                      · {a.referenceM3.toFixed(5)} m³ · {a.onlyHere.length}{' '}
                      {t('unique', 'exclusivas')}
                    </div>
                  ))}
                  {combined.clearances.map((c) => (
                    <p className="height-note" key={c.floor}>
                      {t('Provisional height change', 'Alteração de altura provisória')} · {c.floor}{' '}
                      · {c.fromMm} → {c.toMm} mm
                    </p>
                  ))}
                  <small>
                    {
                      (building
                        ? combined.interfaces
                        : combined.interfaces.filter((i) => i.lower === floor)
                      )
                        .flatMap((i) => i.walls)
                        .filter((w) => w.unmatchedMm > 0).length
                    }{' '}
                    {t(
                      'upper walls with incomplete centre-line alignment. Review offsets and gaps in the report.',
                      'paredes superiores com eixos parcialmente ou não alinhados. Consulte o relatório.',
                    )}
                  </small>
                </div>
              )}
              {report.clearance && (
                <p className="height-note">
                  {t(
                    'Applying also changes provisional height',
                    'Aplicar também altera a altura provisória',
                  )}{' '}
                  · {report.clearance.floor} · {report.clearance.fromMm} → {report.clearance.toMm}{' '}
                  mm
                </p>
              )}
              <p>
                {t('Matched and proposed only', 'Apenas verificadas e propostas')} · IFC{' '}
                {report.referenceM3.toFixed(5)} m³ · Arqon {report.authoredM3.toFixed(5)} m³ · Δ{' '}
                {report.deltaM3} m³
              </p>
              <div className="tools">
                <select
                  aria-label={t('Status', 'Estado')}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                >
                  <option value="all">{t('All walls', 'Todas')}</option>
                  <option value="review">{t('Unresolved', 'Por resolver')}</option>
                  {(
                    [
                      'blocked',
                      'proposed',
                      'matched',
                      'diverged',
                      'excluded',
                      'unsupported',
                    ] as const
                  ).map((s) => (
                    <option key={s} value={s}>
                      {label(s)}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="GlobalId"
                  placeholder="GlobalId"
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                />
                {combined && (
                  <Issues
                    focus={focus}
                    source={proposal.next}
                    compile={compile}
                    rows={combined.rows}
                  />
                )}
                <button onClick={save}>{t('Save storey report', 'Guardar análise')}</button>
              </div>
              <div className="study-scroll">
                <table>
                  <thead>
                    <tr>
                      {pair && <th>{t('Storey', 'Piso')}</th>}
                      <th>GlobalId</th>
                      <th>{t('Status', 'Estado')}</th>
                      <th>IFC m³</th>
                      <th>{t('Review', 'Rever')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.guid}>
                        {combined && <td>{combined.rows.find((w) => w.guid === r.guid)?.floor}</td>}
                        <td>
                          <code>{r.guid}</code>
                        </td>
                        <td>{label(r.status)}</td>
                        <td>{r.referenceM3?.toFixed(5) ?? '—'}</td>
                        <td>
                          {r.reason}
                          {r.neighbours?.map((id) => (
                            <div key={id}>
                              {t('Nearby', 'Próxima')} · <code>{id}</code>
                            </div>
                          ))}
                          {['proposed', 'blocked', 'excluded'].includes(r.status) && (
                            <button
                              onClick={() => {
                                reset()
                                setExclude(
                                  exclude.includes(r.guid)
                                    ? exclude.filter((id) => id !== r.guid)
                                    : [...exclude, r.guid],
                                )
                              }}
                            >
                              {r.status === 'excluded'
                                ? t('Include', 'Incluir')
                                : t('Exclude', 'Excluir')}
                            </button>
                          )}
                          {unresolved(r) && (
                            <button onClick={() => inspect(floor, [r.guid])}>3D</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details>
                <summary>{t('Preview .arq', 'Pré-visualizar .arq')}</summary>
                <pre>{proposal.next}</pre>
              </details>
              <div className="tools">
                <button
                  disabled={!pending.length}
                  onClick={() =>
                    inspect(
                      floor,
                      pending.map((r) => r.guid),
                    )
                  }
                >
                  {t('Show unresolved in 3D', 'Ver pendentes em 3D')}
                </button>
                <button
                  className="primary"
                  disabled={!report.proposed}
                  onClick={() => {
                    try {
                      apply(proposal)
                    } catch (e) {
                      setError(String(e))
                    }
                  }}
                >
                  {t('Apply proposed walls', 'Aplicar paredes propostas')} · {report.proposed}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </dialog>
  )
}
