import { SurveyPanel } from './Survey'
import { surveyEdit } from '../sdk/survey.js'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  exportParcel,
  importParcel,
  importRestrictions,
  geographicReport,
  type Geography,
} from '../sdk/geography.js'
import { parcelEdit, type Parcel, type Planning, type XY } from '../sdk/planning.js'
import type { TextEdit } from '../sdk/room-edit.js'
import { pdmEdit, readPDM } from '../sdk/feira.js'

// Published image neatlines, not page corners. Grid labels apply to sheet 153-2 only.
const maps = [
  {
    label: 'Ordenamento I',
    url: 'https://cm-feira.pt/documents/20142/2998982/153-2.jpg/fff31c71-7ee7-a71a-9e74-3998a0a1a9a3?t=1791305796725',
    hash: '6cf6c81d1924fa3db2fe663012a3b53fb0bf550b612de78fe6ca1108feb609af',
    left: 938,
    top: 570,
  },
  {
    label: 'Condicionantes I',
    url: 'https://cm-feira.pt/documents/20142/3000105/153-2.jpg/ff91515c-6846-dd5b-1d7b-709da0314762',
    hash: '5c312a348a59efb41f800997c9f9b62989da6d585af430080eed9078f4961a39',
    left: 480,
    top: 596,
  },
]
type Report = NonNullable<Planning['geography']>
function MapView({ data }: { data: Report }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [layer, setLayer] = useState(-1),
    [scale, setScale] = useState(1),
    [status, setStatus] = useState('')
  const [local, setLocal] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  async function loadLocal(file: File | undefined) {
    if (!file) return
    try {
      if (file.size > 16000000) throw Error('Use an original municipal sheet 153-2.')
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const hash = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join(
        '',
      )
      const index = maps.findIndex((m) => m.hash === hash)
      if (index < 0)
        throw Error(
          'Unrecognised sheet. Use an unmodified 153-2 JPEG matching the calibrated edition.',
        )
      setFileError('')
      setLocal(file)
      setLayer(index)
    } catch (e) {
      setFileError(String(e))
    }
  }
  const sheet = maps[layer]
  const xs = data.boundary.map((p) => p[0]),
    ys = data.boundary.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  const inside = x >= -40002 && x + w <= -32002 && y >= 134998 && y + h <= 139998
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const span = Math.max(w, h) * 1.3 * scale,
      west = x + w / 2 - span / 2,
      north = y + h / 2 + span / 2,
      k = 600 / span
    function line(points: XY[], colour: string, fill: string) {
      ctx.beginPath()
      for (const [u, v] of points) ctx.lineTo((u - west) * k, (north - v) * k)
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 8
      ctx.stroke()
      ctx.strokeStyle = colour
      ctx.lineWidth = 4
      ctx.stroke()
    }
    function draw(image?: HTMLImageElement) {
      ctx.fillStyle = '#e7efec'
      ctx.fillRect(0, 0, 600, 600)
      if (image && sheet) {
        const u = sheet.left + ((west + 40002) * 6298) / 8000,
          v = sheet.top + ((139998 - north) * 3938) / 5000
        const sx = (8000 / 6298) * k,
          sy = (5000 / 3938) * k
        ctx.save()
        ctx.beginPath()
        ctx.rect((-40002 - west) * k, (north - 139998) * k, 8000 * k, 5000 * k)
        ctx.clip()
        ctx.drawImage(image, -u * sx, -v * sy, image.width * sx, image.height * sy)
        ctx.restore()
      }
      line(data.boundary, '#005f72', '#05d9e427')
      for (const c of data.intersections)
        for (const poly of c.clipped) line(poly[0]!, '#aa4500', '#ff8a00a0')
      const length = 10 ** Math.floor(Math.log10(span / 3))
      ctx.fillStyle = '#ffffffed'
      ctx.fillRect(10, 539, Math.max(145, length * k + 20), 52)
      ctx.fillStyle = '#152f34'
      ctx.font = 'bold 24px system-ui'
      ctx.fillText(length.toPrecision(3).replace(/\.0+$/, '') + ' m', 20, 569)
      ctx.fillRect(20, 578, length * k, 4)
      ctx.fillStyle = 'white'
      ctx.fillRect(527, 15, 62, 43)
      ctx.fillStyle = '#143942'
      ctx.fillText('N ↑', 535, 45)
    }
    draw()
    if (!sheet) {
      setStatus('')
      return
    }
    let active = true
    setStatus('Loading municipal sheet…')
    const im = new Image()
    im.referrerPolicy = 'no-referrer'
    im.onload = () => {
      if (!active) return
      if (im.naturalWidth !== 9362 || im.naturalHeight !== 4961) {
        setStatus('Sheet size changed. Verify the map manually.')
        return
      }
      draw(im)
      setStatus(
        (local ? 'Local copy · ' : '') + 'Approximate alignment · verify on the original sheet.',
      )
    }
    im.onerror = () => {
      if (active) setStatus('Sheet unavailable. Showing parcel only.')
    }
    const url = local ? URL.createObjectURL(local) : sheet.url
    im.src = url
    return () => {
      if (local) URL.revokeObjectURL(url)
      active = false
    }
  }, [data, scale, sheet, x, y, w, h, local])
  return (
    <>
      <canvas width="600" height="600" ref={ref} aria-label="Grid north parcel and intersections" />
      <label>
        Map extent
        <select value={scale} onChange={(ev) => setScale(+ev.target.value)}>
          <option value="1">Parcel</option>
          <option value="3">Neighbourhood</option>
          <option value="8">Wider area</option>
        </select>
      </label>
      {inside ? (
        <>
          <label>
            Feira · sheet 153-2
            <select
              value={layer}
              onChange={(ev) => {
                setLocal(null)
                setFileError('')
                setLayer(+ev.target.value)
              }}
            >
              <option value="-1">Offline outline</option>
              {maps.map((m, i) => (
                <option value={i} key={m.label}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <small>
            Choosing a sheet downloads the municipal image. No parcel coordinates are sent.
          </small>
          <label>
            Or load original 153-2 JPEG
            <input
              type="file"
              accept=".jpg,.jpeg"
              onChange={(ev) => {
                void loadLocal(ev.target.files?.[0])
                ev.target.value = ''
              }}
            />
          </label>
          {fileError && <small role="alert">{fileError}</small>}
          {sheet && (
            <>
              <small role="status">{status}</small>
              <a target="_blank" rel="noreferrer" href={sheet.url}>
                Original sheet · CM Feira ↗
              </a>
            </>
          )}
        </>
      ) : (
        <small>Outside sheet 153-2. Use a local vector extract.</small>
      )}
    </>
  )
}
type Props = { report: Planning; source: string; commit: (s: string, edits: TextEdit[]) => void }
export function GeoPanel({ report, source, commit }: Props) {
  const p = report.parcel,
    g = p.geo,
    data = report.geography
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Parcel | null>(null)
  function save(next: Parcel) {
    try {
      const changed =
        JSON.stringify([p.boundary, g?.origin, g?.rotationDeg]) !==
        JSON.stringify([next.boundary, next.geo?.origin, next.geo?.rotationDeg])
      const edits = [parcelEdit(source, next)]
      if (changed && readPDM(source)) edits.push(pdmEdit(source, null))
      if (changed && report.survey) edits.push(surveyEdit(source, null))
      commit(source, edits)
    } catch (e) {
      setError(String(e))
    }
  }
  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    function field(key: string) {
      return String(form.get(key) ?? '').trim()
    }
    async function file(key: string) {
      const f = form.get(key)
      if (!(f instanceof File) || !f.name) return undefined
      if (f.size > 1000000) throw Error('Use an extract smaller than 1 MB.')
      return JSON.parse(await f.text()) as unknown
    }
    try {
      setPending(null)
      setError('')
      const geo: Geography = {
        crs: 'EPSG:3763',
        origin: [+field('east'), +field('north')],
        rotationDeg: +field('rotation'),
        reference: field('reference'),
        restrictions: form.has('clear') ? [] : (g?.restrictions.slice() ?? []),
      }
      if (field('expected') || field('tolerance')) {
        if (!field('expected') || !field('tolerance')) throw Error('Enter both area and tolerance.')
        geo.expectedM2 = +field('expected')
        geo.toleranceM2 = +field('tolerance')
      }
      const parcel = await file('boundary'),
        layer = await file('layer')
      if (layer !== undefined)
        geo.restrictions.push(...importRestrictions(layer, field('restriction')))
      const next = { ...p, geo }
      if (parcel !== undefined) {
        if (!field('setback')) throw Error('Choose a study setback for all new edges.')
        next.boundary = importParcel(parcel, geo)
        next.setbacks = next.boundary.map(() => +field('setback'))
        next.reference = geo.reference
      }
      parcelEdit(source, next)
      geographicReport(next)
      setPending(next)
    } catch (e) {
      setError(String(e))
    }
  }
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(exportParcel(p), null, 2)], { type: 'application/geo+json' }),
    )
    link.download = report.building + '.geojson'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <div className="geoPanel">
      {data && g && (
        <>
          <strong>PT-TM06 / ETRS89 · EPSG:3763</strong>
          <small>{g.reference}</small>
          <MapView data={data} />
          <SurveyPanel key={source} report={report} source={source} commit={commit} />
          <div className="siteMetric">
            <span>Projected area</span>
            <strong>{data.areaM2.toFixed(3)} m²</strong>
          </div>
          {data.deltaM2 !== null && (
            <>
              <small>
                Reference {g.expectedM2} m² · tolerance ±{g.toleranceM2} m²
              </small>
              <strong className={data.withinTolerance ? 'pass' : 'fail'}>
                {data.withinTolerance ? 'Within' : 'Outside'} tolerance · Δ{' '}
                {data.deltaM2.toFixed(3)} m²
              </strong>
            </>
          )}
          <small>
            Area agreement cannot verify position or title. Orange shows imported overlaps only.
          </small>
          {data.intersections.map((r, i) => (
            <div key={i}>
              <small>{r.reference}</small>
              <br />
              <b>
                {r.areaM2.toFixed(3)} m² · {r.percent.toFixed(2)}%
              </b>
            </div>
          ))}
          <button onClick={download}>Export parcel GeoJSON</button>
        </>
      )}
      <details>
        <summary>{g ? 'Edit georeference and layers' : 'Georeference / import GeoJSON'}</summary>
        <form onSubmit={prepare} onChange={() => setPending(null)}>
          <small>
            PT-TM06 coordinates of the local model origin. Positive rotation runs counterclockwise
            from grid east.
          </small>
          <label>
            Source and date
            <input name="reference" required defaultValue={g?.reference} />
          </label>
          {(
            [
              ['east', 'Easting', g?.origin[0]],
              ['north', 'Northing', g?.origin[1]],
              ['rotation', 'Rotation °', g?.rotationDeg ?? 0],
              ['expected', 'Reference area (m²)', g?.expectedM2],
              ['tolerance', 'Tolerance (m²)', g?.toleranceM2],
            ] as const
          ).map(([name, label, v], i) => (
            <label key={name}>
              {label}
              <input required={i < 3} name={name} type="number" step="any" defaultValue={v} />
            </label>
          ))}
          <small>
            Optional files · RFC 7946 longitude, latitude. The model stays in place. A new boundary
            replaces all setbacks.
          </small>
          <label>
            Replace parcel
            <input name="boundary" type="file" accept=".geojson,.json" />
          </label>
          <label>
            New setback (m)
            <input type="number" name="setback" min="0" step="any" />
          </label>
          <label>
            Restriction extract
            <input type="file" name="layer" accept=".geojson,.json" />
          </label>
          <label>
            Restriction source
            <input name="restriction" />
          </label>
          {!!g?.restrictions.length && (
            <label>
              Clear existing restrictions
              <input name="clear" type="checkbox" />
            </label>
          )}
          <button>Preview geography</button>
        </form>
        {pending && (
          <div className="geoPreview">
            <strong>
              {pending.boundary.length} edges · {geographicReport(pending).areaM2.toFixed(3)} m² ·{' '}
              {pending.geo?.restrictions.length} layers
            </strong>
            <MapView data={geographicReport(pending)} />
            <small>
              Recheck the area reference and study limits. A change to the frame or boundary clears
              municipal and survey evidence. Undo restores it.
            </small>
            <button onClick={() => save(pending)}>Apply geography</button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </details>
    </div>
  )
}
