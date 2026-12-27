import { wallIntersections } from '../sdk/envelope.js'
import { useMemo, useState, useRef } from 'react'
import { proposeProfiles } from '../sdk/profiles.js'
import { t } from '../web/locale'

type Args = Parameters<typeof proposeProfiles>
export function Profiles({
  source,
  compile,
  apply,
  groups,
  digest,
  profileIds,
}: Args[1] & { source: string; compile: Args[2]; apply: (s: string, next: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [fit, fitProfiles] = useState(false)
  const [below, allow] = useState(false)
  const [snapshot, review] = useState('')
  const [excluded, set] = useState<string[]>([])
  const result = useMemo(() => {
    if (!snapshot) return null
    try {
      const p = proposeProfiles(
        snapshot,
        { groups, digest, profileIds },
        compile,
        excluded,
        below,
        fit,
      )
      const r = compile(p.next)
      if (!r.success) throw Error('Invalid proposal')
      const pairs = wallIntersections(r.model)
      return { ...p, pairs }
    } catch (e) {
      return String(e)
    }
  }, [snapshot, groups, digest, profileIds, compile, excluded, below, fit])
  const title = t('IFC profiles', 'Perfis IFC')
  function close() {
    dialog.current?.close()
    review('')
  }
  return (
    <>
      <button
        className="space-check"
        onClick={() => {
          set([])
          fitProfiles(false)
          allow(false)
          review(source)
          dialog.current?.showModal()
        }}
      >
        {title}
      </button>
      <dialog
        ref={dialog}
        onCancel={close}
        className="space-study storey-review"
        aria-label={title}
      >
        <div className="tools">
          <h2>{title}</h2>
          <button onClick={close}>{t('Close', 'Fechar')}</button>
        </div>
        <p>
          {t(
            'Run after storey reconciliation. Check wall junctions and overlaps before accepting.',
            'Executar após reconciliar os pisos. Verifique as ligações e sobreposições das paredes antes de aceitar.',
          )}
        </p>
        <label>
          <input
            type="checkbox"
            checked={below}
            onChange={(e) => {
              allow(e.target.checked)
            }}
          />
          {t(
            'Include walls extending below the storey (up to 1 m). Check overlaps.',
            'Incluir paredes abaixo do piso (até 1 m). Verifique sobreposições.',
          )}
        </label>
        <label>
          <input type="checkbox" checked={fit} onChange={(e) => fitProfiles(e.target.checked)} />
          {t('Fit rounded junctions · up to 0.5 mm', 'Ajustar encontros arredondados · até 0,5 mm')}
        </label>
        {typeof result === 'string' ? (
          <p role="alert">{result}</p>
        ) : (
          result && (
            <>
              {result.adjustments.length > 0 && (
                <details>
                  <summary>
                    {t('Junction adjustments', 'Ajustes de encontros')} ·{' '}
                    {result.adjustments.length}
                  </summary>
                  {result.adjustments.map((a) => (
                    <p key={a.guid}>
                      {a.guid} ·{' '}
                      {a.kind === 'restore IFC faces'
                        ? t('Restore IFC faces as a profile', 'Repor faces IFC como perfil')
                        : t('Shared vertex', 'Vértice partilhado')}{' '}
                      · {(a.deltaM3 * 1e6).toFixed(2)} cm³
                    </p>
                  ))}
                </details>
              )}
              <div className="tools">
                <button onClick={() => set([])}>{t('Select all', 'Selecionar tudo')}</button>
                <button onClick={() => set(result.rows.map((r) => r.guid))}>
                  {t('Clear selection', 'Limpar seleção')}
                </button>
                <strong>{result.volume.toFixed(3)} m³</strong>
                <button
                  className="primary"
                  disabled={!result.selected.length || snapshot !== source}
                  onClick={() => {
                    apply(snapshot, result.next)
                    close()
                  }}
                >
                  {t('Apply profiles', 'Aplicar perfis')} · {result.selected.length}
                </button>
              </div>
              {!!result.pairs.length && (
                <details>
                  <summary>
                    {t('Review wall intersections', 'Rever interseções de paredes')} ·{' '}
                    {result.pairs.length}
                  </summary>
                  <div style={{ maxHeight: 125, overflow: 'auto' }}>
                    {result.pairs.map((p) => (
                      <div key={p.a + ' ' + p.b}>
                        {p.a} / {p.b} ·{' '}
                        {p.overlapM3 === null
                          ? t('Check in 3D', 'Verificar em 3D')
                          : p.overlapM3.toPrecision(4) + ' m³'}
                      </div>
                    ))}
                  </div>
                </details>
              )}
              {!result.rows.length && <p>{t('No additional profiles', 'Sem perfis adicionais')}</p>}
              <div className="study-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t('Storey', 'Piso')}</th>
                      <th>{t('Base (mm)', 'Base (mm)')}</th>
                      <th>GlobalId</th>
                      <th>{t('Plane', 'Plano')}</th>
                      <th>m³</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.guid}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={r.guid}
                            checked={!excluded.includes(r.guid)}
                            onChange={(e) =>
                              set(
                                e.target.checked
                                  ? excluded.filter((x) => x !== r.guid)
                                  : [...excluded, r.guid],
                              )
                            }
                          />
                          {r.floor}
                        </td>
                        <td style={{ color: r.baseMm < 0 ? '#ab4529' : undefined }}>{r.baseMm}</td>
                        <td>{r.guid}</td>
                        <td>{r.plane}</td>
                        <td>{r.volume.toFixed(5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <details>
                  <summary>{t('Preview .arq', 'Pré-visualizar .arq')}</summary>
                  <pre>
                    {result.next
                      .split('\n')
                      .filter((l) => l.trimStart().startsWith('form Profile'))
                      .join('\n')}
                  </pre>
                </details>
              </div>
            </>
          )
        )}
      </dialog>
    </>
  )
}
