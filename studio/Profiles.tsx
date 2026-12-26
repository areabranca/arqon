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
  const [snapshot, review] = useState('')
  const [excluded, set] = useState<string[]>([])
  const result = useMemo(() => {
    if (!snapshot) return null
    try {
      return proposeProfiles(snapshot, { groups, digest, profileIds }, compile, excluded)
    } catch (e) {
      return String(e)
    }
  }, [snapshot, groups, digest, profileIds, compile, excluded])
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
        {typeof result === 'string' ? (
          <p role="alert">{result}</p>
        ) : (
          result && (
            <>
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
              {!result.rows.length && <p>{t('No additional profiles', 'Sem perfis adicionais')}</p>}
              <div className="study-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t('Storey', 'Piso')}</th>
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
