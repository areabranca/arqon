import { useRef, useState } from 'react'
import type { Model } from '../sdk/model.js'
import { compareSpaces } from '../tools/space-study.js'
import reference from '../exchange/spaces.json'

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
        Compare IFC spaces
      </button>
      <dialog className="space-study" aria-label="IFC space comparison" ref={dialog}>
        {report && (
          <>
            <div className="tools">
              <h2>Schependomlaan · IFC space comparison</h2>
              <button onClick={save}>Save report</button>
              <button onClick={() => dialog.current?.close()}>Close</button>
            </div>
            <p>
              <strong>
                {report.matched} / {report.rows.length} spaces matched · {report.extra.length} added
              </strong>
              <br />
              IFC net {report.net.toFixed(3)} m² · Arqon {report.actual.toFixed(3)} m² · Difference{' '}
              {(report.actual - report.net).toFixed(3)} m²
            </p>
            <p>
              Original space outlines rounded to 1 mm, with a 0.01 m² area tolerance per room.
              Heights and levels checked. Synthetic 5 mm wall outlines and default slabs are for
              display only. Exclude them from takeoffs.
            </p>
            <input
              aria-label="Filter spaces"
              placeholder="Find room, use or issue"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {report.extra.length > 0 && <p>Added · {report.extra.join(', ')}</p>}
            <div className="study-scroll">
              <table>
                <thead>
                  <tr>
                    {['Arqon', 'IFC room', 'Use', 'Net m²', 'Model m²', 'Result'].map((h) => (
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
                        <td>{r.issues.join(', ') || 'Match'}</td>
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
