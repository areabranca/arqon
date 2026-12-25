import { useRef, useState } from 'react'
import { inspectSource, pinEdition } from '../sdk/language.js'
import type { Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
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
        Check source
      </button>
      <dialog className="languageCheck" ref={dialog} aria-label="Source check">
        <h2>Source check</h2>
        {report && (
          <>
            <strong className={report.valid ? 'pass' : 'fail'}>
              {report.valid ? 'Source valid' : 'Review required'}
            </strong>
            <p>
              Language 1 · {report.declared ? 'Explicit' : 'Implicit'} · Model{' '}
              {report.contracts.model} · {report.bytes.toLocaleString()} bytes
            </p>
            {report.diagnostics.map((d, i) => (
              <div key={i}>
                <b>
                  {d.code} · Line {d.line}
                </b>
                <p>{d.message}</p>
                <small>{d.hint}</small>
              </div>
            ))}
            {report.valid && (
              <p>Syntax and supported declarations checked. Professional review is separate.</p>
            )}
            {report.valid &&
              !report.declared &&
              (report.hasReview ? (
                <p>Keep this project unmarked to preserve its review history.</p>
              ) : (
                <>
                  <p>
                    Add <code>// @arqon 1</code> as the first line. This changes the revision.
                    Regenerate external assessments and edit requests. Undo is available.
                  </p>
                  <button onClick={pin}>Pin language edition</button>
                </>
              ))}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button onClick={() => dialog.current?.close()}>Close</button>
      </dialog>
    </>
  )
}
