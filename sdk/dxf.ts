import { validRing } from './geography.js'
import type { XY } from './planning.js'

// Strict ASCII exchange subset. Never infer units, close open paths or flatten arcs.
export function readDXF(text: string, layer: string): XY[] {
  if (!layer.trim() || text.length > 1048576 || text.includes('\0'))
    throw Error('Choose a layer in a small ASCII DXF.')
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  while (lines.length && lines.at(-1) === '') lines.pop()
  if (lines.length % 2) throw Error('Truncated DXF.')
  type Pair = [number, string]
  const pairs: Pair[] = []
  for (let i = 0; i < lines.length; i += 2) {
    const code = lines[i]!.trim()
    if (!/^\d+$/.test(code)) throw Error('Invalid DXF group code.')
    if (code !== '999') pairs.push([Number(code), lines[i + 1]!.trim()])
  }
  const numeric = (s?: string) => {
    if (!s || !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s) || !Number.isFinite(Number(s)))
      throw Error('Invalid DXF number.')
    return Number(s)
  }
  let section = '',
    units = 0,
    ended = false,
    entities = 0
  const rings: XY[][] = []
  for (let i = 0; i < pairs.length; ) {
    const [code, kind] = pairs[i++]!
    if (code !== 0 || ended) throw Error('Invalid DXF structure.')
    const start = i
    while (i < pairs.length && pairs[i]![0] !== 0) i++
    const fields = pairs.slice(start, i)
    if (kind === 'SECTION') {
      if (section || fields[0]?.[0] !== 2) throw Error('Invalid DXF section.')
      section = fields[0][1]
      if (section === 'HEADER')
        fields.forEach(([c, v], j) => {
          if (c === 9 && v === '$INSUNITS') {
            const u = fields[j + 1]
            if (units || u?.[0] !== 70 || numeric(u[1]) !== 6)
              throw Error('Expected DXF units in metres.')
            units = 6
          }
        })
      if (section === 'ENTITIES') entities++
      continue
    }
    if (kind === 'ENDSEC') {
      if (!section) throw Error('Unexpected ENDSEC.')
      section = ''
      continue
    }
    if (kind === 'EOF') {
      ended = true
      continue
    }
    if (section !== 'ENTITIES') continue
    const one = (c: number, fallback?: number) => {
      const matches = fields.filter(([k]) => k === c)
      if (matches.length > 1) throw Error('Duplicate DXF field.')
      return !matches.length && fallback !== undefined ? fallback : numeric(matches[0]?.[1])
    }
    const layers = fields.filter(([k]) => k === 8)
    if (!layers.some(([, v]) => v.toLowerCase() === layer.trim().toLowerCase())) continue
    if (
      layers.length !== 1 ||
      kind !== 'LWPOLYLINE' ||
      ![1, 129].includes(one(70)) ||
      one(67, 0) !== 0
    )
      throw Error('Use one closed model-space LWPOLYLINE on a dedicated layer.')
    if (
      one(210, 0) ||
      one(220, 0) ||
      one(230, 1) !== 1 ||
      fields.some(([k, v]) => [30, 38, 39, 40, 41, 42, 43].includes(k) && numeric(v) !== 0)
    )
      throw Error('Only flat, straight, zero-width boundaries supported.')
    let x: number | undefined
    const ring: XY[] = []
    for (const [k, v] of fields) {
      if (k === 10) {
        if (x !== undefined) throw Error('Missing Y.')
        x = numeric(v)
      }
      if (k === 20) {
        if (x === undefined) throw Error('Missing X.')
        ring.push([x, numeric(v)])
        x = undefined
      }
    }
    if (x !== undefined || ring.length !== one(90)) throw Error('Incorrect vertex count.')
    if (ring.length > 1 && ring.at(-1)!.every((v, k) => v === ring[0]![k])) ring.pop()
    validRing(ring, false)
    rings.push(ring)
  }
  if (!ended || section || !units || entities !== 1 || rings.length !== 1)
    throw Error('Expected one boundary in a complete PT-TM06 DXF with $INSUNITS 6.')
  return rings[0]!
}
