import { useEffect, useMemo, useRef, useState } from 'react'
import {
  compareAuthored,
  proposeIFC,
  proposeClearance,
  proposeBatch,
  authoredIds,
  type IFCWallCandidate,
} from '../sdk/selective.js'
import type { Model, Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { t } from '../web/locale'
import bundled from '../exchange/authoring.json'

export function AuthorIFC({
  catalog = bundled,
  source,
  model,
  compile,
  commit,
  pick,
  close,
}: {
  catalog?: IFCWallCandidate[]
  source: string
  model: Model
  compile: (s: string) => Result
  commit: (source: string, edits: TextEdit[], key: string) => void
  pick: string
  close: () => void
}) {
  const lookup = useMemo(() => {
    const map = new Map<string, IFCWallCandidate>()
    for (const w of catalog) for (const e of [w, ...w.cuts]) map.set(e.guid, w)
    return map
  }, [catalog])
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState('')
  const [chosen, setChosen] = useState(pick)
  const [error, setError] = useState('')
  const taken = useMemo(() => authoredIds(model), [model])
  const report = useMemo(() => compareAuthored(model, catalog), [model, catalog])
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    )
    a.download = model.building + '-authored.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const available = useMemo(
    () => catalog.filter((w) => ![w, ...w.cuts].some((e) => taken.has(e.guid))),
    [taken, catalog],
  )
  const matches = available.filter((w) =>
    [
      w.floorName ?? 'L' + w.level,
      w.guid,
      ...w.cuts.flatMap((o) => [o.guid, o.kind, o.kind === 'window' ? 'janela' : 'porta']),
    ]
      .join(' ')
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  )
  const w = chosen ? lookup.get(chosen) : matches[0]
  const preview = useMemo(() => {
    if (!w) return null
    try {
      return proposeIFC(source, w, compile)
    } catch (e) {
      return String(e)
    }
  }, [source, w, compile])
  const [selection, setSelection] = useState<IFCWallCandidate[]>([])
  const batch = useMemo(() => {
    if (!selection.length) return null
    try {
      return proposeBatch(source, selection, compile)
    } catch (e) {
      return String(e)
    }
  }, [selection, source, compile])
  const clearance = useMemo(() => {
    if (!w?.floorName || typeof preview !== 'string' || !preview.includes('Wall base crosses'))
      return null
    try {
      return proposeClearance(source, w, compile)
    } catch (e) {
      return String(e)
    }
  }, [w, source, compile, preview])
  function applyAll(next: string, key: string) {
    try {
      commit(source, [{ start: 0, end: source.length, text: next }], key)
      close()
    } catch (e) {
      setError(String(e))
    }
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      el.close()
    }
  }, [])
  const proposal = typeof preview === 'string' ? null : preview
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      className="space-study author-ifc"
      aria-label={t('Author IFC', 'Editar IFC')}
    >
      <div className="tools">
        <h2>{t('Author IFC', 'Editar IFC')}</h2>
        {report.rows.length > 0 && (
          <button onClick={download}>{t('Save comparison', 'Guardar comparação')}</button>
        )}
        <button onClick={close}>{t('Close', 'Fechar')}</button>
      </div>
      <p>
        {t(
          'Pick a wall, door or window in 3D, or search here. A wall and all its matched fills are converted together.',
          'Selecione uma parede, porta ou janela em 3D ou procure aqui. A parede e os vãos associados são convertidos em conjunto.',
        )}
      </p>
      {report.rows.length > 0 && (
        <details>
          <summary>
            {t('Converted walls', 'Paredes convertidas')} · {report.rows.length} ·{' '}
            {report.volumeM3.toFixed(5)} m³
          </summary>
          <div className="study-scroll">
            <table>
              <thead>
                <tr>
                  <th>GlobalId</th>
                  <th>IFC m³</th>
                  <th>Arqon m³</th>
                  <th>Δ m³</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.guid}>
                    <td>{r.guid}</td>
                    <td>{r.referenceM3?.toFixed(5) ?? '—'}</td>
                    <td>{r.volumeM3.toFixed(5)}</td>
                    <td>{r.deltaM3?.toFixed(5) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <input
        aria-label="GlobalId"
        placeholder={t(
          'Filter by GlobalId, level, door or window',
          'Filtrar por GlobalId, piso, porta ou janela',
        )}
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value)
          setChosen('')
          setError('')
        }}
      />
      <div className="ifc-grid">
        <div className="ifc-list">
          <strong>
            {matches.length}{' '}
            {catalog === bundled
              ? t('available hosts', 'paredes disponíveis')
              : t(
                  'wall candidates · check preview',
                  'paredes candidatas · verificar pré-visualização',
                )}
          </strong>
          {matches.map((row) => (
            <button
              key={row.guid}
              aria-pressed={row === w}
              onClick={() => {
                setChosen(row.guid)
                setError('')
              }}
            >
              {row.floorName ?? 'L' + row.level} ·{' '}
              {row.cuts.length
                ? row.cuts
                    .map((o) => (o.kind === 'door' ? t('Door', 'Porta') : t('Window', 'Janela')))
                    .join(' + ')
                : t('Wall', 'Parede')}
              <code>{row.guid}</code>
            </button>
          ))}
        </div>
        <div>
          {w ? (
            <>
              <strong>
                {w.floorName ?? 'L' + w.level} · {t('Wall', 'Parede')} · {w.thickness} mm
              </strong>
              <p>
                <code>{w.guid}</code>
              </p>
              {w.cuts.map((o) => (
                <p key={o.guid}>
                  <b>
                    {o.kind === 'door' ? t('Door', 'Porta') : t('Window', 'Janela')} · {o.width} ×{' '}
                    {o.height} mm
                  </b>
                  <br />
                  <code>{o.guid}</code>
                  <br />
                  {t('Maximum edge difference', 'Diferença máxima entre arestas')} {o.drift} mm
                </p>
              ))}
              {w.cuts.length > 0 && !w.floorName && (
                <p>
                  {t(
                    'Inferred from geometry. Check the match. The opening uses the wall cut and a simplified fill.',
                    'Associação geométrica estimada. Confirme a correspondência. O vão usa o recorte da parede e um preenchimento simplificado.',
                  )}
                </p>
              )}
              {proposal && w.floorName && (
                <button
                  aria-pressed={selection.includes(w)}
                  disabled={!selection.includes(w) && selection.length >= 20}
                  onClick={() =>
                    setSelection(
                      selection.includes(w) ? selection.filter((c) => c !== w) : [...selection, w],
                    )
                  }
                >
                  {selection.includes(w)
                    ? t('Remove from batch', 'Retirar do lote')
                    : t('Add to batch', 'Adicionar ao lote')}
                </button>
              )}
              {proposal && (
                <>
                  <strong>
                    +{proposal.areaM2.toFixed(3)} m² · +{proposal.volumeM3.toFixed(4)} m³
                  </strong>
                  <pre>{proposal.edit.text.trim()}</pre>
                  <button
                    className="apply-ifc"
                    onClick={() => {
                      try {
                        commit(source, [proposal.edit], proposal.key)
                        close()
                      } catch (e) {
                        setError(String(e))
                      }
                    }}
                  >
                    {t('Convert to .arq', 'Converter para .arq')}
                  </button>
                </>
              )}
              {clearance && typeof clearance !== 'string' && (
                <div className="ifc-batch">
                  <b>
                    {t('Reduce provisional height', 'Reduzir altura provisória')} ·{' '}
                    {clearance.lower} · {clearance.old} → {clearance.height} mm
                  </b>
                  <p>
                    {t(
                      'Keep storey elevations and wall base fixed. Check clear height before applying.',
                      'Manter cotas dos pisos e base da parede. Confirme o pé-direito antes de aplicar.',
                    )}
                  </p>
                  <pre>{clearance.wallText.trim()}</pre>
                  <button
                    className="apply-ifc"
                    onClick={() => applyAll(clearance.next, clearance.key)}
                  >
                    {t('Adjust height and convert', 'Ajustar altura e converter')}
                  </button>
                </div>
              )}
              {typeof clearance === 'string' && <p role="alert">{clearance}</p>}
              {typeof preview === 'string' && <p role="alert">{preview}</p>}
            </>
          ) : (
            <p>
              {chosen
                ? t(
                    'This product has no verified conversion. It remains read-only.',
                    'Este elemento não tem conversão verificada. Mantém-se só de leitura.',
                  )
                : t('No matching hosts', 'Sem paredes correspondentes')}
              <br />
              {chosen}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
      {batch && (
        <section className="ifc-batch">
          <b>
            {t('Batch preview', 'Pré-visualizar lote')} · {selection.length}/20
          </b>
          <button onClick={() => setSelection([])}>{t('Clear batch', 'Limpar lote')}</button>
          {typeof batch === 'string' ? (
            <p role="alert">{batch}</p>
          ) : (
            <>
              <pre>{batch.rows.map((r) => r.text).join('\n')}</pre>
              <b>+{batch.volumeM3.toFixed(5)} m³</b>
              <button
                className="apply-ifc"
                onClick={() => applyAll(batch.next, batch.rows[0]!.key)}
              >
                {t('Convert batch', 'Converter lote')}
              </button>
            </>
          )}
        </section>
      )}
    </dialog>
  )
}
