import { useRef, useState } from 'react'
import { inspectSource, pinEdition } from '../sdk/language.js'
import type { Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { diagnosticHintText, t } from '../web/locale'
export function Language({
  read,
  commit,
  compile,
  disabled,
}: {
  read: () => string
  commit: (s: string, edits: TextEdit[]) => void
  compile: (s: string) => Result
  disabled: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [report, setReport] = useState<Awaited<ReturnType<typeof inspectSource>>>()
  const [error, setError] = useState('')
  const source = useRef('')
  async function inspect() {
    dialog.current?.showModal()
    setError('')
    setReport(undefined)
    source.current = read()
    try {
      setReport(await inspectSource(source.current, compile))
    } catch (e) {
      setError(String(e))
    }
  }
  async function pin() {
    try {
      const s = source.current
      const next = await pinEdition(s, compile)
      commit(s, [{ start: 0, end: 0, text: next.slice(0, next.length - s.length) }])
      setReport(await inspectSource(next, compile))
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <>
      <button className="sourceCheck" disabled={disabled} onClick={inspect}>
        {t('Check source', 'Verificar fonte')}
      </button>
      <dialog className="languageCheck" ref={dialog} aria-label={t('Source check', 'Verificação da fonte')}>
        <h2>{t('Source check', 'Verificação da fonte')}</h2>
        {report && (
          <>
            <strong className={report.valid ? 'pass' : 'fail'}>
              {report.valid ? t('Source valid', 'Fonte válida') : t('Review required', 'Revisão necessária')}
            </strong>
            <p>
              {t('Language', 'Linguagem')} 1 · {report.declared ? t('Explicit', 'Explícita') : t('Implicit', 'Implícita')} · {t('Model', 'Modelo')}{' '}
              {report.contracts.model} · {report.bytes.toLocaleString()} {t('bytes', 'bytes')}
            </p>
            {report.diagnostics.map((d, i) => (
              <div key={i}>
                <b>
                  {d.code} · {t('Line', 'Linha')} {d.line}
                </b>
                <p>{d.message}</p>
                <small>{diagnosticHintText(d.hint)}</small>
              </div>
            ))}
            {report.valid && (
              <p>{t('Syntax and supported declarations checked. Professional review is separate.', 'Sintaxe e declarações suportadas verificadas. A revisão profissional é independente.')}</p>
            )}
            {report.valid &&
              !report.declared &&
              (report.hasReview ? (
                <p>{t('Keep this project unmarked to preserve its review history.', 'Mantenha este projeto sem marca para preservar o histórico de revisão.')}</p>
              ) : (
                <>
                  <p>
                    {t('Add', 'Adicione')} <code>// @arqon 1</code>{' '}
                    {t(
                      'as the first line. This changes the revision. Regenerate external assessments and edit requests. Undo is available.',
                      'como primeira linha. Isto altera a revisão. Volte a gerar avaliações externas e pedidos de edição. Pode anular.',
                    )}
                  </p>
                  <button onClick={pin}>{t('Pin language edition', 'Fixar edição da linguagem')}</button>
                </>
              ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button onClick={() => dialog.current?.close()}>{t('Close', 'Fechar')}</button>
      </dialog>
    </>
  )
}
