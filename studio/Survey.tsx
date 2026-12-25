import { FieldReview } from './Field'
import { crusURL, importField } from '../sdk/field.js'
import { editionMatches } from '../sdk/evidence.js'
import { useState, type FormEvent } from 'react'
import { reconcile, surveyEdit, type SurveyReport } from '../sdk/survey.js'
import type { Planning, XY } from '../sdk/planning.js'
import type { TextEdit } from '../sdk/room-edit.js'
const fmt = (n: number) => n.toFixed(3)
function Comparison({ r, cad }: { r: SurveyReport; cad: XY[] }) {
  const s = r.evidence
  const points = [...cad, ...s.boundary, ...s.controls.map((c) => c.observed)]
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.max(...ys)
  const w = Math.max(...xs) - x,
    h = y - Math.min(...ys)
  const scale = 228 / Math.max(w, h)
  const pos = ([u, v]: XY) => [120 + (u - x - w / 2) * scale, 120 + (y - v - h / 2) * scale]
  const path = (ring: XY[]) => 'M' + ring.map((p) => pos(p).join(',')).join('L') + 'Z'
  return (
    <div className="geoPanel">
      <strong>
        {s.mode === 'simulation' ? 'SIMULATION' : 'Declared evidence'} · {s.reference}
      </strong>
      <svg
        role="img"
        aria-label="Grid north up, survey and cadastre over zoning"
        viewBox="0 0 240 240"
        width="100%"
        style={{ background: '#f1f5f4', maxHeight: 280 }}
      >
        {r.cadastralZones.pieces.map((z, i) =>
          z.shape.map((poly, j) => (
            <path
              key={i + '-' + j}
              d={poly.map(path).join('')}
              fillRule="evenodd"
              fill={i % 2 ? '#eec78d' : '#94d4cc'}
            />
          )),
        )}
        <path d={path(cad)} fill="none" stroke="#1b3646" strokeWidth="2" />
        <path
          d={path(s.boundary)}
          fill="none"
          stroke="#ab1877"
          strokeWidth="1.5"
          strokeDasharray="4 2"
        />
        {s.controls.map((c, i) => {
          const [cx, cy] = pos(c.observed)
          return (
            <circle
              key={c.id}
              cx={cx}
              cy={cy}
              r="3"
              stroke="white"
              fill={r.controls[i]!.within ? '#12685d' : '#c3340a'}
            >
              <title>{c.id}</title>
            </circle>
          )
        })}
      </svg>
      <small>
        Grid north ↑ · Solid cadastre · Pink dashed survey · Dots show controls. Shading shows zones
        inside the cadastre.
      </small>
      {(
        [
          ['Cadastre m²', r.cadastreM2],
          ['Survey m²', r.surveyM2],
          ['Net change m²', r.areaDeltaM2],
          ['Shared m²', r.sharedM2],
          ['Disputed m²', r.disputedM2],
          ['Max vertex offset m', r.maxVertexOffsetM],
        ] as const
      ).map(([label, v]) => (
        <div key={label} className="siteMetric">
          <span>{label}</span>
          <b>{fmt(v)}</b>
        </div>
      ))}
      <small>
        Tolerances · {s.positionToleranceM} m / {s.areaToleranceM2} m²
      </small>
      <strong>Control RMS · {r.controlRmsM === null ? '—' : fmt(r.controlRmsM) + ' m'}</strong>
      {r.controls.map((c) => (
        <small key={c.id} className={c.within ? 'pass' : 'fail'}>
          {c.id} · E {fmt(c.eastM)} / N {fmt(c.northM)} · {fmt(c.errorM)} m{' '}
          {c.within ? '✓' : 'outside tolerance'}
        </small>
      ))}
      <strong>{s.zoneReference ?? 'No zoning layer'}</strong>
      {[r.cadastralZones, r.surveyZones].map((z, i) => (
        <div key={i}>
          {i ? 'Survey' : 'Cadastre'} · {z.status}
          <br />
          <small>
            {z.pieces.map((p) => p.code + ' ' + p.percent.toFixed(2) + '%').join(' · ')}
            <br />
            Gap {fmt(z.gapM2)} / overlap {fmt(z.overlapM2)} m²
          </small>
        </div>
      ))}
      {r.restrictions.map((v, i) => (
        <small key={i}>
          {v.reference} · Cadastre {fmt(v.cadastreM2)} / survey {fmt(v.surveyM2)} m²
        </small>
      ))}
      {s.record && (
        <details style={{ overflowWrap: 'anywhere' }}>
          <summary>Source files · {s.record.acquired}</summary>
          {s.record.files.map((f) => (
            <p key={f.kind}>
              {f.name} · SHA-256 {f.sha256}
            </p>
          ))}
        </details>
      )}
      {r.context.map((c, i) => (
        <small key={i}>
          CRUS {c.id} · {c.date} · {c.label} · Cadastre {fmt(c.cadastreM2)} / survey{' '}
          {fmt(c.surveyM2)} m²
        </small>
      ))}
      {r.provisions.map((p) => (
        <a key={p.code} href={p.source} target="_blank" rel="noreferrer">
          {p.code} · Art. {p.article} · {p.name} ·{' '}
          {s.mode === 'simulation'
            ? 'simulation'
            : editionMatches(s.record)
              ? 'review'
              : 'unverified edition'}
        </a>
      ))}
      {r.flags.map((f) => (
        <small className="fail" key={f}>
          {f}
        </small>
      ))}
      <strong>
        {r.proposedZone ? 'Review candidate · ' + r.proposedZone : 'No zone proposed'}
      </strong>
      <small>Professional review required. The parcel and PDM declaration stay unchanged.</small>
    </div>
  )
}
export function SurveyPanel({
  source,
  report,
  commit,
}: {
  source: string
  report: Planning
  commit: (s: string, e: TextEdit[]) => void
}) {
  const [pending, setPending] = useState<SurveyReport | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [remote, setRemote] = useState<File | null>(null)
  const url = crusURL(report.geography!.boundary)
  async function lookup() {
    setLoading(true)
    setError('')
    setRemote(null)
    setPending(null)
    try {
      const res = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(15000),
      })
      if (!res.ok || !res.body) throw Error('DGT unavailable. Import a local extract.')
      const reader = res.body.getReader(),
        chunks: ArrayBuffer[] = []
      let size = 0
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        size += chunk.value.byteLength
        if (size > 1048576) {
          await reader.cancel()
          throw Error('Use a smaller local CRUS extract.')
        }
        chunks.push(new Uint8Array(chunk.value).buffer)
      }
      const file = new File(chunks, 'DGT-CRUS.geojson', { type: 'application/geo+json' })
      const data = JSON.parse(await file.text())
      if (
        !data.features?.length ||
        !data.features.every(
          (f: { properties?: { data_pub_origem?: string } }) => f?.properties?.data_pub_origem,
        )
      )
        throw Error('No dated CRUS features returned.')
      setRemote(file)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }
  async function preview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setPending(null)
    const data = new FormData(e.currentTarget)
    async function file(k: string) {
      const f = data.get(k)
      if (!(f instanceof File) || !f.name) return undefined
      if (f.size > 1048576) throw Error('Use survey files up to 1 MiB.')
      return { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }
    }
    try {
      const zoneReference = remote ? 'DGT CRUS · ' + url : String(data.get('zoneSource')).trim()
      const boundary = await file('outline'),
        controls = await file('controls'),
        zones = remote
          ? { name: remote.name, bytes: new Uint8Array(await remote.arrayBuffer()) }
          : await file('zones')
      if (!boundary) throw Error('Choose a survey file.')
      const edition = String(data.get('edition')),
        layer = String(data.get('dxfLayer'))
      const s = await importField(
        { boundary, ...(controls ? { controls } : {}), ...(zones ? { zones } : {}) },
        {
          mode: data.get('mode') === 'documented' ? 'documented' : 'simulation',
          reference: String(data.get('ref')),
          positionToleranceM: Number(data.get('position')),
          areaToleranceM2: Number(data.get('area')),
          ...(zoneReference ? { zoneReference } : {}),
        },
        {
          acquired: String(data.get('acquired')),
          ...(edition ? { edition, authority: '0109' } : {}),
          ...(boundary.name.toLowerCase().endsWith('.dxf') ? { layer } : {}),
        },
      )
      surveyEdit(source, s)
      setPending(reconcile(report.parcel, s))
    } catch (err) {
      setError(String(err))
    }
  }
  const current = pending ?? report.survey
  return (
    <div className="geoPanel">
      <strong>Survey reconciliation {pending ? '· preview' : ''}</strong>
      {current && <Comparison r={current} cad={report.geography!.boundary} />}
      {pending ? (
        <>
          <button onClick={() => commit(source, [surveyEdit(source, pending.evidence)])}>
            Apply survey
          </button>
          <button onClick={() => setPending(null)}>Cancel preview</button>
        </>
      ) : (
        report.survey && (
          <button onClick={() => commit(source, [surveyEdit(source, null)])}>Remove survey</button>
        )
      )}
      {!pending && report.survey && <FieldReview plan={report} source={source} commit={commit} />}
      <details>
        <summary>Import survey GeoJSON or DXF</summary>
        <form onSubmit={preview} onChange={() => setPending(null)}>
          <small>
            GeoJSON in WGS84 or DXF in PT-TM06 metres. Use one closed LWPOLYLINE. Optional Point
            features with id and model x,y in metres, optional Polygons with zone codes.
          </small>
          <label>
            Evidence
            <select name="mode">
              <option value="simulation">Simulation</option>
              <option value="documented">Documented</option>
            </select>
          </label>
          <label>
            Survey source and date
            <input required name="ref" />
          </label>
          <label>
            Acquisition date
            <input
              type="date"
              required
              name="acquired"
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
          </label>
          <label>
            DXF layer (EPSG:3763)
            <input name="dxfLayer" defaultValue="LIMITE" />
          </label>
          <label>
            Feira plan publication date (GeoJSON zone codes only)
            <input name="edition" type="date" />
          </label>
          <label>
            Survey boundary
            <input required type="file" name="outline" />
          </label>
          <label>
            Control points
            <input type="file" name="controls" />
          </label>
          <small>
            Optional DGT lookup sends the parcel bounding box to ogcapi.dgterritorio.gov.pt. Check
            publication dates before use.
          </small>
          <button type="button" disabled={loading} onClick={lookup}>
            {loading ? 'Fetching…' : 'Fetch DGT CRUS'}
          </button>
          {remote ? (
            <>
              <small>Using DGT CRUS · {remote.size} bytes</small>
              <button
                type="button"
                onClick={() => {
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(remote)
                  a.download = remote.name
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                }}
              >
                Save CRUS extract
              </button>
              <button
                type="button"
                onClick={() => {
                  setRemote(null)
                  setPending(null)
                }}
              >
                Use local layer
              </button>
            </>
          ) : (
            <>
              <label>
                Zoning polygons or DGT CRUS
                <input type="file" name="zones" />
              </label>
              <label>
                Zoning source and date
                <input name="zoneSource" />
              </label>
            </>
          )}
          <label>
            Position tolerance (m)
            <input required type="number" step="any" min="0" name="position" defaultValue="0.1" />
          </label>
          <label>
            Disputed area tolerance (m²)
            <input required type="number" step="any" min="0" name="area" defaultValue="2" />
          </label>
          <button disabled={loading} type="submit">
            Preview survey
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </details>
    </div>
  )
}
