import { ReadinessPanel } from './Readiness'
import { GeoPanel } from './Geography'
import { Feira } from './Feira'
import { useState, type FormEvent } from 'react'
import {
  planning,
  planningHTML,
  planningReport,
  readParcel,
  parcelEdit,
  type Parcel,
  type Planning,
} from '../sdk/planning.js'
import type { Model, Result } from '../sdk/model.js'
import type { TextEdit } from '../sdk/room-edit.js'

const labels = {
  coveragePct: 'Coverage %',
  far: 'Floor area ratio',
  sealedPct: 'Impermeability %',
  heightM: 'Height (m)',
  storeys: 'Storeys',
}
const keys = Object.keys(labels) as (keyof typeof labels)[]
function fmt(n: number | null) {
  return n === null ? '—' : String(+n.toFixed(5))
}
export function Site({
  source,
  model,
  report,
  commit,
  compile,
  overlay,
  toggle,
}: {
  source: string
  model: Model
  report: Planning | null
  commit: (s: string, edits: TextEdit[]) => void
  compile: (s: string) => Result
  overlay: boolean
  toggle: () => void
}) {
  const [error, setError] = useState('')
  let p: Parcel | null
  try {
    p = readParcel(source)
  } catch (e) {
    return <p role="alert">{String(e)} · Fix @parcel in source.</p>
  }
  let issue = ''
  if (p && !report)
    try {
      planning(source, model)
    } catch (e) {
      issue = String(e)
    }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      const data = new FormData(e.currentTarget)
      const field = (k: string) => String(data.get(k) ?? '').trim()
      const vertices = field('edges')
        .split(/\r?\n/)
        .map((line) => {
          const parts = line.trim().split(/\s+/)
          if (parts.length !== 3) throw Error('Use X Y setback on each line.')
          return parts.map(Number)
        })
      const surfaces = field('surfaces')
        ? field('surfaces')
            .split(/\r?\n/)
            .map((line) => {
              const [name, a, c, ...extra] = line.split('|').map((s) => s.trim())
              if (!name || !a || !c || extra.length)
                throw Error('Use name | area | coefficient on each line.')
              return { name, areaM2: Number(a), coefficient: Number(c) }
            })
        : []
      const parcel: Parcel = {
        ...(p?.geo ? { geo: p.geo } : {}),
        reference: field('reference'),
        boundary: vertices.map((v) => [v[0]!, v[1]!]),
        setbacks: vertices.map((v) => v[2]!),
        surfaces,
        coveragePct: +field('coveragePct'),
        far: +field('far'),
        sealedPct: +field('sealedPct'),
        heightM: +field('heightM'),
        storeys: +field('storeys'),
      }
      if (p?.geo && JSON.stringify(p.boundary) !== JSON.stringify(parcel.boundary))
        throw Error('Use the georeference form to replace mapped boundaries.')
      const edit = parcelEdit(source, parcel)
      setError('')
      commit(source, [edit])
    } catch (e) {
      setError(String(e))
    }
  }
  async function download(html: boolean) {
    try {
      const r = await planningReport(source, compile)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([html ? planningHTML(r) : JSON.stringify(r, null, 2)], {
          type: html ? 'text/html;charset=utf-8' : 'application/json',
        }),
      )
      a.download = r.building + '.planning.' + (html ? 'html' : 'json')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch (e) {
      setError(String(e))
    }
  }
  function metric(label: string, c: Planning['checks']['far']) {
    return (
      <div key={label} className="siteMetric">
        <span>{label}</span>
        <b className={c.within === null ? 'missing' : c.within ? 'pass' : 'fail'}>
          {fmt(c.actual)} / {fmt(c.limit)}{' '}
          {c.within === false ? '!' : c.within === null ? '?' : '✓'}
        </b>
      </div>
    )
  }
  return (
    <div className="ptPanel sitePanel">
      <strong>Site · Planning study</strong>
      <small>
        Project limits and municipal checks are shown separately. Verify all measurements.
      </small>
      {issue && <p role="alert">{issue}</p>}
      {report && (
        <>
          <div className="siteStats">
            {[
              ['Parcel', report.areaM2],
              ['After setbacks', report.envelopeM2],
              ['Footprint', report.footprintM2],
              ['Floor area', report.grossM2],
              ['Equivalent sealed', report.sealedM2],
            ].map(([label, n]) => (
              <div key={String(label)}>
                <small>{label}</small>
                <strong>{fmt(n as number | null)} m²</strong>
              </div>
            ))}
          </div>
          <button aria-pressed={overlay} onClick={toggle}>
            {overlay ? 'Hide' : 'Show'} planning envelope
          </button>
          <small>
            Teal · project setbacks and height only. Red · boundary with a shortfall. Hidden in
            exploded view.
          </small>
          {report.warnings.map((w) => (
            <strong key={w} className="fail">
              {w}
            </strong>
          ))}
          {report.survey && (
            <ReadinessPanel key={source} source={source} compile={compile} commit={commit} />
          )}
          <GeoPanel source={source} report={report} commit={commit} />
          <Feira
            report={report.municipal}
            source={source}
            commit={commit}
            edgeCount={report.edges.length}
          />
          <strong>Design / project maximum</strong>
          {keys.map((k) => metric(labels[k], report.checks[k]))}
          <strong>Setbacks · actual / minimum</strong>
          {report.edges.map((e) =>
            metric('Edge ' + e.edge + ' (m)', {
              actual: e.actualM,
              limit: e.minimumM,
              within: e.within,
            }),
          )}
          <small>{p?.reference}</small>
        </>
      )}
      <details open={!report}>
        <summary>Parcel and limits</summary>
        <form onSubmit={save}>
          <label>
            Study reference
            <input name="reference" required defaultValue={p?.reference} />
          </label>
          <label>
            Vertices · X Y setback (m)
            <textarea
              required
              name="edges"
              rows={5}
              placeholder={'0 0 5\n20 0 5\n20 25 4\n0 25 3'}
              defaultValue={p?.boundary
                .map(([x, y], i) => [x, y, p!.setbacks[i]].join(' '))
                .join('\n')}
            />
          </label>
          <small>
            Simple parcel in boundary order. Each setback applies from that vertex to the next,
            closing at the first.
          </small>
          {keys.map((k) => (
            <label key={k}>
              {labels[k]}
              <input
                required
                type="number"
                step={k === 'storeys' ? 1 : 'any'}
                min="0"
                name={k}
                defaultValue={p?.[k]}
              />
            </label>
          ))}
          <label>
            Open surfaces · name | m² | coefficient
            <textarea
              name="surfaces"
              rows={3}
              placeholder="Paving | 60 | 0.5"
              defaultValue={p?.surfaces
                .map((s) => [s.name, s.areaM2, s.coefficient].join(' | '))
                .join('\n')}
            />
          </label>
          <small>
            List non-overlapping areas outside the footprint. Omitted ground counts as permeable.
            Use decimal points.
          </small>
          <button>Save parcel</button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <details>
            <summary>Measurement basis</summary>
            <p>{report.basis}</p>
            {report.floorAreas.map((f) => (
              <p key={f.floor}>
                {f.floor} · {fmt(f.areaM2)} m²
              </p>
            ))}
          </details>
          <button onClick={() => download(true)}>Relatório urbanístico</button>
          <button onClick={() => download(false)}>Export planning JSON</button>
        </>
      )}
    </div>
  )
}
