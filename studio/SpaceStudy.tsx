import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import { compareSpaces } from '../tools/space-study.js'
import reference from '../exchange/spaces.json'
import { t } from '../web/locale'

export function SpaceStudy({
  model,
  open,
  disabled,
}: {
  model: Model
  open: (id: string) => void
  disabled: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState('')
  const [report, setReport] = useState<ReturnType<typeof compareSpaces>>()
  function save() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              reference: reference.source,
              credit: reference.credit,
              scope: 'Space outlines and heights only',
              ...report,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'space-comparison.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <>
      <button
        className="space-check"
        disabled={disabled}
        onClick={() => {
          setReport(compareSpaces(model, reference.spaces))
          setFilter('')
          dialog.current?.showModal()
        }}
      >
        {t('Compare IFC spaces', 'Comparar espaços IFC')}
      </button>
      <dialog className="space-study" aria-label={t('IFC space comparison', 'Comparação de espaços IFC')} ref={dialog}>
        {report && (
          <>
            <div className="tools">
              <h2>{t('Schependomlaan · IFC space comparison', 'Schependomlaan · Comparação de espaços IFC')}</h2>
              <button onClick={save}>{t('Save report', 'Guardar relatório')}</button>
              <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
            </div>
            <p>
              <strong>
                {report.matched} / {report.rows.length} {t('spaces matched', 'espaços coincidentes')} · {report.extra.length} {t('added', 'adicionados')}
              </strong>
              <br />
              {t('IFC net', 'IFC líquido')} {report.net.toFixed(3)} m² · Arqon {report.actual.toFixed(3)} m² · {t('Difference', 'Diferença')}{' '}
              {(report.actual - report.net).toFixed(3)} m²
            </p>
            <p>
              {t(
                'Original space outlines rounded to 1 mm, with a 0.01 m² area tolerance per room. Heights and levels checked. Synthetic 5 mm wall outlines and default slabs are for display only. Exclude them from takeoffs.',
                'Contornos originais arredondados a 1 mm, com tolerância de 0,01 m² por compartimento. Alturas e cotas verificadas. Contornos sintéticos de parede de 5 mm e lajes por omissão servem só para visualização. Exclua-os das medições.',
              )}
            </p>
            <input
              aria-label={t('Filter spaces', 'Filtrar espaços')}
              placeholder={t('Find room, use or issue', 'Procurar compartimento, uso ou problema')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {report.extra.length > 0 && <p>{t('Added', 'Adicionados')} · {report.extra.join(', ')}</p>}
            <div className="study-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      'Arqon',
                      t('IFC room', 'Compartimento IFC'),
                      t('Use', 'Uso'),
                      t('Net m²', 'Líquido m²'),
                      t('Model m²', 'Modelo m²'),
                      t('Result', 'Resultado'),
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...report.rows]
                    .sort((a, b) => b.issues.length - a.issues.length)
                    .filter((r) =>
                      [r.name, r.key, r.usage, ...r.issues]
                        .join(' ')
                        .toLowerCase()
                        .includes(filter.toLowerCase()),
                    )
                    .map((r) => (
                      <tr key={r.key}>
                        <td>
                          <button
                            disabled={r.actual === null}
                            onClick={() => {
                              dialog.current?.close()
                              open(r.key)
                            }}
                          >
                            {r.key}
                          </button>
                        </td>
                        <td title={r.id}>{r.name}</td>
                        <td>{r.usage}</td>
                        <td>{r.net.toFixed(4)}</td>
                        <td>{r.actual?.toFixed(4) ?? '—'}</td>
                        <td>{r.issues.join(', ') || t('Match', 'Coincide')}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p>ROOT bv · Hendriks Bouw en Ontwikkeling · Stijn van Schaijk · CC BY 4.0</p>
          </>
        )}
      </dialog>
    </>
  )
}
