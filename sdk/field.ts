import { revision } from './review.js'
import { readDXF } from './dxf.js'
import { importSurvey, type Survey } from './survey.js'
import { geometry, toLonLat } from './geography.js'
import { codeFor, validateEvidence, type Evidence } from './evidence.js'
export { readDXF }
export type InputFile = { name: string; bytes: Uint8Array }
export async function fingerprint(file: InputFile) {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(file.bytes))
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function importField(
  files: { boundary: InputFile; controls?: InputFile; zones?: InputFile },
  metadata: Parameters<typeof importSurvey>[1],
  options: { acquired: string; layer?: string; edition?: string; authority?: string },
): Promise<Survey> {
  const record: Evidence = { ...options, files: [], context: [] }
  const decode = async (kind: keyof typeof files) => {
    const f = files[kind]
    if (!f) return undefined
    if (f.bytes.length > 1048576) throw Error('Use files up to 1 MiB.')
    record.files.push({ kind, name: f.name, sha256: await fingerprint(f) })
    return new TextDecoder('utf-8', { fatal: true }).decode(f.bytes)
  }
  const raw = await decode('boundary')
  if (!raw) throw Error('Missing survey file.')
  const dxf = /\.dxf$/i.test(files.boundary.name)
  if (dxf && metadata.mode === 'documented' && /ARQON_SIMULATION/i.test(raw))
    throw Error('Use simulation mode for this DXF.')
  const ring = dxf ? readDXF(raw, options.layer ?? '') : null
  const boundary = ring
    ? { type: 'Polygon', coordinates: [[...ring, ring[0]!].map(toLonLat)] }
    : JSON.parse(raw)
  const points = await decode('controls'),
    vectors = await decode('zones')
  let zones = vectors === undefined ? undefined : JSON.parse(vectors)
  if (zones?.type === 'Feature' && zones.properties?.data_pub_origem !== undefined)
    zones = { type: 'FeatureCollection', features: [zones] }
  if (
    zones?.type === 'FeatureCollection' &&
    Array.isArray(zones.features) &&
    zones.features.some(
      (f: { properties?: Record<string, unknown> }) => f?.properties?.data_pub_origem !== undefined,
    )
  ) {
    if (
      'crs' in zones ||
      zones.features.length > 24 ||
      zones.links?.some((l: { rel: string }) => l.rel === 'next') ||
      zones.numberMatched > zones.features.length
    )
      throw Error('Use a complete, small CRUS extract.')
    const mapped = []
    const dates = new Set<string>()
    for (const f of zones.features) {
      const p = f.properties
      if (
        f.type !== 'Feature' ||
        p?.dtcc !== '0109' ||
        typeof p.designacao_no_plano !== 'string' ||
        typeof p.data_pub_origem !== 'string' ||
        p.fid == null ||
        p.simulation === true
      )
        throw Error('Expected Feira CRUS features.')
      const label = p.designacao_no_plano,
        date = p.data_pub_origem.slice(0, 10)
      record.context.push({ id: String(p.fid), date, label, ring: geometry(f, false) })
      dates.add(date)
      const zone = codeFor(label)
      if (zone) mapped.push({ ...f, properties: { zone } })
    }
    if (dates.size !== 1) throw Error('Separate mixed PDM editions.')
    record.edition = record.context[0]!.date
    record.authority = '0109'
    zones = mapped.length ? { type: 'FeatureCollection', features: mapped } : undefined
  }
  if (vectors !== undefined && !metadata.zoneReference?.trim())
    throw Error('Supply a vector reference.')
  validateEvidence(record)
  const s = importSurvey(
    boundary,
    metadata,
    points === undefined ? undefined : JSON.parse(points),
    zones,
  )
  const result = { ...s, boundary: ring ?? s.boundary, record }
  record.digest = await revision(JSON.stringify(result))
  return result
}
export { fieldReview, decisionEdit, type Decision } from './field-review.js'

// Construct only. Network access is an explicit action in the consumer.
export function crusURL(ring: Survey['boundary']) {
  if (!ring.length) throw Error('A mapped boundary is required.')
  const points = ring.map(toLonLat)
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1])
  const low = (a: number[]) => Math.floor(Math.min(...a) * 10000) / 10000
  const high = (a: number[]) => Math.ceil(Math.max(...a) * 10000) / 10000
  return (
    'https://ogcapi.dgterritorio.gov.pt/collections/crus/items?bbox=' +
    [low(x), low(y), high(x), high(y)].join(',') +
    '&limit=24&f=json'
  )
}
