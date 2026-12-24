import { useState, type FormEvent } from 'react'
import {
  evidenceEdit,
  portugalPack,
  portugalHTML,
  portugalReport,
  screenPortugal,
  type PTRecord,
  type Finding,
} from '../sdk/portugal.js'
import type { Model, Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'
import type { EditOperation } from '../sdk/review.js'

type Props = {
  compile: (s: string) => Result
  source: string
  model: Model
  commit: (s: string, edits: TextEdit[]) => void
  focus: (key: string) => void
  preview: (op: EditOperation) => void
}
const labels = { pass: 'Pass', fail: 'Fail', missing: 'Missing', review: 'Review' }
export function Portugal({ compile, source, model, commit, focus, preview }: Props) {
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  let report
  try {
    report = screenPortugal(source, model)
  } catch (e) {
    return <p role="alert">{String(e)} · Fix the annotation in source.</p>
  }
  const { summary, context, evidence, findings } = report
  const options = model.floors.flatMap((f) => [
    ...(f.stair ? [{ key: f.name + '.' + f.stair.id, element: 'stair' }] : []),
    ...f.rooms
      .filter((r) => r.kind === 'room')
      .map((r) => ({ key: f.name + '.' + r.name, element: 'room' })),
    ...f.walls.flatMap((w) =>
      w.openings
        .filter((o) => o.kind === 'door')
        .map((o) => ({ key: f.name + '.' + o.id, element: 'door' })),
    ),
  ])
  const selected = options.find((o) => o.key === target) ?? options[0]
  const record = evidence.find((r) => r.target === selected?.key)
  function write(value: Parameters<typeof evidenceEdit>[1]) {
    try {
      const edit = evidenceEdit(source, value)
      if (
        new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
          .length > 65536
      )
        throw Error('Source exceeds 64 KiB.')
      commit(source, [edit])
    } catch (e) {
      setError(String(e))
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selected) return
    const data = new FormData(e.currentTarget)
    const base = { target: selected.key, reference: String(data.get('reference') ?? '') }
    const fields: Record<string, string | number | boolean> = {}
    for (const [key, value] of data.entries()) {
      if (!value || key === 'reference') continue
      fields[key] = key.endsWith('Mm')
        ? Number(value)
        : value === 'yes'
          ? true
          : value === 'no'
            ? false
            : String(value)
    }
    // evidenceEdit validates all fields before modifying the document.
    write({ ...base, ...fields } as PTRecord)
  }
  async function download(html = false) {
    try {
      const result = await portugalReport(source, compile)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(
        new Blob([html ? portugalHTML(result) : JSON.stringify(result, null, 2)], {
          type: html ? 'text/html;charset=utf-8' : 'application/json',
        }),
      )
      link.download = model.building + (html ? '.pt.html' : '.pt.json')
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (e) {
      setError(String(e))
    }
  }
  const ordered = (['fail', 'missing', 'pass', 'review'] as const).flatMap((status) =>
    findings.filter((f) => f.status === status),
  )
  function card(f: Finding) {
    const locate = options.some((o) => o.key === f.target)
    return (
      <article className={'finding ' + f.status} key={f.target + f.check}>
        <div>
          <strong>{f.check}</strong>
          <b>{labels[f.status]}</b>
        </div>
        {locate ? (
          <button
            className="locatePT"
            title="Locate in model"
            onClick={() => {
              setTarget(f.target)
              focus(f.target)
            }}
          >
            {f.target}
          </button>
        ) : (
          <small>{f.target}</small>
        )}
        {f.clearMm !== undefined && (
          <div className="measure">
            {f.clearMm} mm <span>/ {f.minimumMm} mm min.</span>
          </div>
        )}
        <p>{f.reason}</p>
        <small>
          {f.clause}
          {f.reference ? ' · ' + f.reference : ''}
        </small>
        {f.proposal && (
          <button className="primary" onClick={() => preview(f.proposal!)}>
            Preview correction
          </button>
        )}
      </article>
    )
  }
  return (
    <div className="ptPanel">
      <div>
        <strong>Portugal · Accessibility</strong>
        <p>New dwellings · National pilot</p>
      </div>
      <div className="ptSummary">
        {(['pass', 'fail', 'missing', 'review'] as const).map((s) => (
          <div key={s} className={s}>
            <b>{summary[s]}</b>
            {labels[s]}
          </div>
        ))}
      </div>
      <p>
        Checks use declared measurements and deductions. A qualified designer must verify scope and
        evidence. No permit decision.
      </p>
      <button className="primary" onClick={() => download(true)}>
        Relatório PT
      </button>
      <button onClick={() => download()}>Export JSON report</button>
      <details open={!context}>
        <summary>{context?.municipality || 'Project scope'}</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const d = new FormData(e.currentTarget)
            write({
              country: 'PT',
              scope: String(d.get('scope')),
              municipality: String(d.get('municipality')).trim(),
            })
          }}
        >
          <label>
            Portugal · Municipality
            <input
              name="municipality"
              defaultValue={context?.municipality}
              placeholder="Municipality"
            />
          </label>
          <label>
            Work type
            <select
              name="scope"
              defaultValue={
                context?.scope === 'new-dwelling' && context.country === 'PT'
                  ? 'new-dwelling'
                  : 'other'
              }
            >
              <option value="other">Other / uncertain</option>
              <option value="new-dwelling">New dwelling</option>
            </select>
          </label>
          <button>Save scope</button>
        </form>
      </details>
      {selected && (
        <details>
          <summary>Element evidence</summary>
          <form key={selected.key} onSubmit={save}>
            <label>
              Element
              <select
                aria-label="Evidence target"
                value={selected.key}
                onChange={(e) => setTarget(e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.key}>{o.key}</option>
                ))}
              </select>
            </label>
            <EvidenceFields element={selected.element} record={record} />
            <label>
              Detail reference
              <input name="reference" defaultValue={record?.reference} />
            </label>
            <button>Save evidence</button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      <a href={portugalPack.source} target="_blank" rel="noreferrer">
        DL 163/2006 · Annex ↗
      </a>
      <small>
        Checked {portugalPack.checkedOn} · Pack {portugalPack.version}
      </small>
      {ordered.map(card)}
    </div>
  )
}
function EvidenceFields({ element, record }: { element: string; record: PTRecord | undefined }) {
  const [kind, setKind] = useState<string>(record?.kind ?? 'review')
  const known: Record<string, unknown> = record ?? {}
  function number(name: string, label: string) {
    return (
      <label key={name}>
        {label} (mm)
        <input type="number" min="0" name={name} defaultValue={String(known[name] ?? '')} />
      </label>
    )
  }
  function question(name: string, label: string) {
    return (
      <label>
        {label}
        <select
          name={name}
          defaultValue={known[name] === undefined ? '' : known[name] ? 'yes' : 'no'}
        >
          <option value="">Unknown</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>
    )
  }
  return (
    <>
      <label>
        Use
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="review">Professional review</option>
          {element === 'room' ? (
            <>
              <option value="entrance">Dwelling entrance</option>
              <option value="kitchen">Kitchen</option>
              <option value="corridor">Corridor segment</option>
            </>
          ) : element === 'stair' ? (
            <option value="stair">Internal stair</option>
          ) : (
            <option value="single-door">Single-leaf door</option>
          )}
        </select>
      </label>
      {kind === 'corridor' && (
        <>
          <label>
            Width measured along
            <select
              name="across"
              defaultValue={record?.kind === 'corridor' ? record.across : 'width'}
            >
              <option value="width">X axis</option>
              <option value="depth">Y axis</option>
            </select>
          </label>
          {question('lateralDoors', 'Lateral room doors')}
        </>
      )}
      {kind === 'single-door' && (
        <p>
          For hinged or pivot doors measure clear passage at 90°. Include the leaf and opposite
          stop.
        </p>
      )}
      {kind === 'stair' && (
        <>
          {question('habitable', 'Serves habitable rooms?')}
          {question('alternative', 'Alternative ramp or mechanical lift?')}
          <p>
            Measure the narrowest landing and intermediate platform. Measure depths along travel.
          </p>
          {number('landingWidthMm', 'Minimum landing width')}
          {number('topMm', 'Top landing depth')}
          {number('bottomMm', 'Bottom landing depth')}
        </>
      )}
      {['stair', 'corridor', 'single-door'].includes(kind) &&
        number('lossMm', kind === 'stair' ? 'Flight width deduction' : 'Total width deduction')}
      {kind === 'single-door' && number('headLossMm', 'Total height deduction')}
      {(kind === 'entrance' || kind === 'kitchen') && (
        <>
          <p>
            Measure one unobstructed rectangle for a 360° turn after finishes and fittings. Exclude
            counter overlap here.
          </p>
          {number('clearWidthMm', 'Clear X')}
          {number('clearDepthMm', 'Clear Y')}
        </>
      )}
      {kind === 'kitchen' && (
        <>
          {number('gapMm', 'Minimum counter gap to wall or counter')}
          <p>
            Optional overlap along one axis. Up to 100 mm per side counts with a plinth at least 300
            mm high.
          </p>
          <label>
            Overlap axis
            <select name="axis" defaultValue={record?.kind === 'kitchen' ? record.axis : ''}>
              <option value="">None specified</option>
              <option value="x">X axis</option>
              <option value="y">Y axis</option>
            </select>
          </label>
          {number('startMm', 'Overlap at start')}
          {number('endMm', 'Overlap at end')}
          {number('plinthMm', 'Minimum plinth height')}
        </>
      )}
    </>
  )
}
