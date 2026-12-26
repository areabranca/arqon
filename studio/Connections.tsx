import { useRef, useState } from 'react'
import { connectionEdits } from '../sdk/connections.js'
import { t } from '../web/locale'
type Edit = ReturnType<typeof connectionEdits>[number]
export function Connections({
  source,
  compile,
  apply,
}: {
  source: string
  compile: Parameters<typeof connectionEdits>[1]
  apply: (s: string, edits: Edit[]) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [revision, setSource] = useState('')
  const [rows, set] = useState<Edit[]>([])
  const [error, warn] = useState('')
  const label = t('Connections', 'Ligações')
  return (
    <>
      <button
        className="space-check"
        onClick={() => {
          setSource(source)
          warn('')
          try {
            set(connectionEdits(source, compile))
          } catch (e) {
            set([])
            warn(String(e))
          }
          ref.current?.showModal()
        }}
      >
        {label}
      </button>
      <dialog ref={ref} className="space-study storey-review" aria-label={label}>
        <div className="tools">
          <h2>{label}</h2>
          <button onClick={() => ref.current?.close()}>{t('Close', 'Fechar')}</button>
        </div>
        <p>
          {t(
            'The host stays continuous. Review the change in branch volume before applying one edit. Detaching can restore an overlap.',
            'A parede principal mantém-se contínua. Reveja a alteração de volume antes de aplicar. Desligar pode criar uma sobreposição.',
          )}
        </p>
        {!rows.length && (
          <p>
            {error ||
              t(
                'No eligible T junctions. Place the branch endpoint inside an earlier straight wall.',
                'Sem ligações em T disponíveis. Coloque o extremo dentro de uma parede reta anterior.',
              )}
          </p>
        )}
        <div className="study-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Branch', 'Ramal')}</th>
                <th>{t('Host', 'Parede principal')}</th>
                <th>.arq</th>
                <th>Δ m³</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.branch}</td>
                  <td>{r.host}</td>
                  <td>
                    <code>
                      {r.remove ? '− ' : '+ '}join {r.side} {r.host}
                    </code>
                  </td>
                  <td>{r.deltaM3.toFixed(5)}</td>
                  <td>
                    <button
                      className="primary"
                      disabled={source !== revision}
                      onClick={() => {
                        apply(revision, [r])
                        ref.current?.close()
                      }}
                    >
                      {r.remove ? t('Detach', 'Desligar') : t('Connect', 'Ligar')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </dialog>
    </>
  )
}
