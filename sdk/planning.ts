import { outsideEnvelope } from './envelope.js'
import clip from 'polygon-clipping'
import { measure } from './survey.js'
import { fieldReview, reviewHTML } from './field-review.js'
import { concaveSite } from './concave.js'
import { readSurvey, reconcile, surveyHTML } from './survey.js'
import { simpleRing, geographicReport, validateGeo, type Geography } from './geography.js'
import { municipalHTML } from './feira.js'
import { assessMunicipal, readMunicipal } from './municipal.js'
import type { Model, Result, Floor } from './model.js'
import { revision } from './review.js'
export type XY = [number, number]
type Surface = { name: string; areaM2: number; coefficient: number }
export interface Parcel {
  geo?: Geography
  reference: string
  boundary: XY[]
  setbacks: number[]
  heightM: number
  storeys: number
  coveragePct: number
  far: number
  sealedPct: number
  surfaces: Surface[]
}
const eps = 1e-8
const clean = (n: number) => Number(n.toFixed(9))
const tag = /^[ \t]*\/\/[ \t]*@parcel\b([^\r\n]*)/gm
function at<T>(a: T[], i: number) {
  return a[i % a.length]!
}
function area(p: XY[]) {
  return (
    p.reduce((sum, [x, y], i) => {
      const [u, v] = at(p, i + 1)
      return sum + x * v - y * u
    }, 0) / 2
  )
}
function edge(p: XY[], i: number) {
  const [x, y] = p[i]!,
    [u, v] = at(p, i + 1),
    len = Math.hypot(u - x, v - y)
  const sign = Math.sign(area(p))
  return ([a, b]: XY) => (sign * ((u - x) * (b - y) - (v - y) * (a - x))) / len
}
function number(v: unknown, max = 1e6): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max
}
function fields(o: unknown, keys: string): o is Record<string, unknown> {
  return (
    !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).sort().join(' ') === keys
  )
}
function validate(p: unknown): Parcel {
  if (
    !fields(
      p,
      'boundary coveragePct far ' +
        (p && typeof p === 'object' && 'geo' in p ? 'geo ' : '') +
        'heightM reference sealedPct setbacks storeys surfaces',
    ) ||
    typeof p.reference !== 'string' ||
    !p.reference.trim()
  )
    throw Error('Supply a reference and all parcel fields.')
  if ('geo' in p) validateGeo(p.geo)
  const b = p.boundary
  if (
    !Array.isArray(b) ||
    b.length < 3 ||
    b.length > 128 ||
    !b.every(
      (q) =>
        Array.isArray(q) &&
        q.length === 2 &&
        q.every((n) => typeof n === 'number' && number(Math.abs(n))),
    )
  )
    throw Error('Expected 3–128 local [X,Y] vertices in metres.')
  simpleRing(b)
  if (
    !Array.isArray(p.setbacks) ||
    p.setbacks.length !== b.length ||
    !p.setbacks.every((n) => number(n))
  )
    throw Error('Provide one nonnegative setback per edge.')
  if (
    !number(p.coveragePct, 100) ||
    !number(p.sealedPct, 100) ||
    !number(p.far) ||
    !number(p.heightM) ||
    !number(p.storeys) ||
    !Number.isInteger(p.storeys)
  )
    throw Error('Invalid limits. Use percentages from 0 to 100 and whole storeys.')
  if (
    !Array.isArray(p.surfaces) ||
    !p.surfaces.every(
      (s) =>
        fields(s, 'areaM2 coefficient name') &&
        typeof s.name === 'string' &&
        s.name.trim() &&
        !/[|\r\n]/.test(s.name) &&
        number(s.areaM2, 1e12) &&
        number(s.coefficient, 1),
    )
  )
    throw Error('Each surface needs a name, nonnegative area and coefficient from 0 to 1.')
  return p as unknown as Parcel
}
export function readParcel(source: string) {
  const matches = [...source.matchAll(tag)]
  if (matches.length > 1) throw Error('Duplicate @parcel declaration.')
  if (!matches.length) return null
  return validate(JSON.parse(matches[0]![1]!))
}
export function parcelEdit(source: string, p: Parcel) {
  const text = '// @parcel ' + JSON.stringify(validate(p))
  const matches = [...source.matchAll(tag)]
  if (matches.length > 1) throw Error('Duplicate @parcel declaration.')
  const m = matches[0]
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const edit = m
    ? { start: m.index, end: m.index + m[0].length, text }
    : {
        start: source.length,
        end: source.length,
        text: (source.endsWith('\n') ? '' : nl) + text + nl,
      }
  if (
    new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
      .length > 262144
  )
    throw Error('Source exceeds 256 KiB.')
  return edit
}
// Clip by each inward offset half-plane, preserving either winding.
function inset(p: Parcel) {
  let out = p.boundary
  for (const [i, s] of p.setbacks.entries()) {
    const d = edge(p.boundary, i)
    const next: XY[] = []
    for (const [j, a] of out.entries()) {
      const b = at(out, j + 1),
        da = d(a) - s,
        db = d(b) - s
      if (da >= 0) next.push(a)
      if (da * db < 0) {
        const t = da / (da - db)
        next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
      }
    }
    out = next
  }
  return Math.abs(area(out)) > eps ? out : []
}
// Split orthogonal rooms into vertical strips. Square caps join perimeter walls.
type Rect = [number, number, number, number]
function rectangles(f: Floor) {
  const result: Rect[] = []
  const rooms = f.rooms.filter((r) => r.kind === 'room')
  const ids = new Set(rooms.map((r) => r.name))
  for (const r of rooms) {
    const b = r.boundary
    if (
      b.some(([x, y], i) => {
        const [a, c] = at(b, i + 1)
        return a !== x && c !== y
      })
    )
      throw Error('Planning supports orthogonal rooms only · ' + f.name + '.' + r.name)
    const xs = [...new Set(b.map((q) => q[0]))].sort((a, b) => a - b)
    for (let i = 1; i < xs.length; i++) {
      const left = xs[i - 1]!,
        right = xs[i]!,
        x = (left + right) / 2
      const ys = b
        .filter(([a], j) => a < x !== at(b, j + 1)[0] < x)
        .map((q) => q[1])
        .sort((a, b) => a - b)
      for (let j = 1; j < ys.length; j += 2) result.push([left, ys[j - 1]!, right, ys[j]!])
    }
  }
  for (const w of f.walls) {
    if (!w.sides.some((s) => ids.has(s.slice(0, s.lastIndexOf('.'))))) continue
    const [x, y] = w.from,
      [u, v] = w.to,
      h = w.thickness / 2
    result.push([Math.min(x, u) - h, Math.min(y, v) - h, Math.max(x, u) + h, Math.max(y, v) + h])
  }
  return result
}
function union(rects: Rect[]) {
  const xs = [...new Set(rects.flatMap((r) => [r[0], r[2]]))].sort((a, b) => a - b)
  const sorted = rects.slice().sort((a, b) => a[1] - b[1])
  let total = 0
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i - 1]!,
      dx = xs[i]! - x
    let top = -Infinity
    for (const [a, y, b, v] of sorted) {
      if (a > x || b <= x || v <= top) continue
      total += dx * (v - Math.max(y, top))
      top = v
    }
  }
  return clean(total)
}
// Geometric measurements remain available without a parcel or a zoning assumption.
export function projectAreas(model: Model) {
  const physical = model.floors.some((f) => f.construction)
  if (
    physical &&
    model.floors.some(
      (f) => !f.construction || !f.envelope || (outsideEnvelope(f) ?? Infinity) > 1e-6,
    )
  )
    throw Error('Explicit construction requires a separate planning footprint review.')
  const floors = model.floors.filter(
    (f) => f.elevation >= 0 && (physical || f.rooms.some((r) => r.kind === 'room')),
  )
  if (!floors.length) throw Error('Expected an enclosed floor at or above datum zero.')
  const parts = physical ? [] : floors.map(rectangles)
  const all = parts.flat()
  const rings: XY[][] = physical
    ? floors.map((f) => f.envelope!)
    : all.map(([x, y, u, v]) => [
        [x, y],
        [u, y],
        [u, v],
        [x, v],
      ])
  const floorAreas = floors.map((f, i) => ({
    floor: f.name,
    areaM2: physical ? clean(Math.abs(area(f.envelope!))) : union(parts[i]!),
  }))
  const footprintM2 = physical
      ? clean(measure(clip.union([rings[0]!], ...rings.slice(1).map((r) => [r]))))
      : union(all),
    grossM2 = clean(floorAreas.reduce((a, f) => a + f.areaM2, 0))
  return { physical, floors, rings, floorAreas, footprintM2, grossM2 }
}
export function planning(source: string, model: Model) {
  const pdm = readMunicipal(source)
  const parcel = readParcel(source)
  if (!parcel) throw Error('Declare a parcel first.')
  const { physical, floors, rings, floorAreas, footprintM2, grossM2 } = projectAreas(model)
  const areaM2 = clean(Math.abs(area(parcel.boundary)))
  const survey = readSurvey(source)
  const convex = parcel.boundary.every((_, i) => {
    const d = edge(parcel.boundary, i)
    return parcel.boundary.every((q) => d(q) >= -eps)
  })
  const complex = convex ? null : concaveSite(parcel, rings)
  const envelope = complex ? (complex.envelopes[0] ?? []) : inset(parcel),
    envelopes = complex?.envelopes ?? (envelope.length ? [envelope] : []),
    envelopeM2 = clean(complex?.envelopeM2 ?? Math.abs(area(envelope)))
  const edges =
    complex?.edges ??
    parcel.setbacks.map((minimumM, i) => {
      const d = edge(parcel.boundary, i)
      let actualM = Infinity
      for (const ring of rings) for (const p of ring) actualM = Math.min(actualM, d(p))
      return { edge: i + 1, minimumM, actualM: clean(actualM), within: actualM + eps >= minimumM }
    })
  const contained = complex?.contained ?? edges.every((e) => e.actualM >= -eps)
  const remainingM2 = areaM2 - footprintM2 - parcel.surfaces.reduce((a, s) => a + s.areaM2, 0)
  const sealedM2 =
    contained && remainingM2 >= -eps
      ? footprintM2 + parcel.surfaces.reduce((a, s) => a + s.areaM2 * s.coefficient, 0)
      : null
  const heightM = Math.max(...floors.map((f) => f.elevation + f.height + (f.roofThickness ?? 0)))
  function check(actual: number | null, limit: number) {
    return {
      actual: actual === null ? null : clean(actual),
      limit,
      within: actual === null ? null : actual <= limit + eps,
    }
  }
  const checks = {
    coveragePct: check(contained ? (100 * footprintM2) / areaM2 : null, parcel.coveragePct),
    far: check(contained ? grossM2 / areaM2 : null, parcel.far),
    sealedPct: check(sealedM2 === null ? null : (100 * sealedM2) / areaM2, parcel.sealedPct),
    heightM: check(heightM, parcel.heightM),
    storeys: check(floors.length, parcel.storeys),
  }
  const warnings: string[] = []
  if (physical)
    warnings.push('Declared gross envelopes include voids and require professional review.')
  if (complex)
    warnings.push(
      'Concave site. Inset arcs are conservatively approximated. Clearances use finite segments.',
    )
  if (!contained) warnings.push('Building crosses the parcel boundary. Site indices withheld.')
  else if (sealedM2 === null)
    warnings.push('Declared surfaces exceed the available land. Check for overlap.')
  if (!envelope.length) warnings.push('Setbacks leave no buildable area.')
  if (model.floors.some((f) => f.elevation < 0)) warnings.push('Below-datum floors excluded.')
  if (model.floors.some((f) => f.rooms.some((r) => r.kind !== 'room')))
    warnings.push('Declare uncovered pools and terraces separately in surfaces.')
  return {
    ...(survey ? { survey: reconcile(parcel, survey) } : {}),
    ...(parcel.geo ? { geography: geographicReport(parcel) } : {}),
    ...(pdm
      ? {
          municipal: assessMunicipal(source, pdm, {
            floorAreas: floorAreas.map((r, i) => ({
              areaM2: r.areaM2,
              elevation: floors[i]!.elevation,
            })),
            below: model.floors.some((f) => f.elevation < 0),
            boundary: parcel.boundary,
            areaM2,
            coveragePct: checks.coveragePct.actual,
            storeys: floors.length,
            hasZero: floors.some((f) => f.elevation === 0),
            grossAllM2: clean(
              grossM2 +
                model.floors
                  .filter((f) => f.elevation < 0)
                  .reduce(
                    (a, f) => a + (physical ? Math.abs(area(f.envelope!)) : union(rectangles(f))),
                    0,
                  ),
            ),
          }),
        }
      : {}),
    building: model.building,
    parcel,
    areaM2,
    envelope,
    envelopes,
    convex,
    envelopeM2,
    edges,
    floorAreas,
    footprintM2,
    grossM2,
    sealedM2: sealedM2 === null ? null : clean(sealedM2),
    checks,
    warnings,
    professionalReviewRequired: true,
    basis:
      'Project assumptions only. Above-datum room and wall projections, square joins, flat datum. Footprint coefficient 1, undeclared open land 0. Municipal checks, if present, are reported separately.',
  }
}
export type Planning = ReturnType<typeof planning>
export async function planningReport(source: string, compile: (s: string) => Result) {
  const r = compile(source)
  if (!r.success) throw Error(r.diagnostics[0]?.message ?? 'Invalid project')
  const plan = planning(source, r.model)
  return {
    ...plan,
    ...(plan.survey || source.includes('@fieldReview')
      ? { fieldReview: await fieldReview(source) }
      : {}),
    revision: await revision(source),
  }
}

export function planningHTML(r: Awaited<ReturnType<typeof planningReport>>) {
  const esc = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const fmt = (n: number | null) =>
    n === null ? '—' : n.toLocaleString('pt-PT', { maximumFractionDigits: 6 })
  function row(name: string, c: Planning['checks']['far'], unit = '') {
    const status =
      c.within === null ? 'Rever dados' : c.within ? 'Dentro do limite' : 'Fora do limite'
    return (
      '<tr><td>' +
      name +
      '</td><td>' +
      fmt(c.actual) +
      unit +
      '</td><td>' +
      fmt(c.limit) +
      unit +
      '</td><td class="' +
      (c.within ? 'ok' : 'warn') +
      '">' +
      status +
      '</td></tr>'
    )
  }
  const messages = new Map([
    [
      'Building crosses the parcel boundary. Site indices withheld.',
      'A projeção ultrapassa a parcela. Índices indisponíveis.',
    ],
    [
      'Declared surfaces exceed the available land. Check for overlap.',
      'A área declarada excede o solo disponível. Rever sobreposições.',
    ],
    ['Setbacks leave no buildable area.', 'Os afastamentos não deixam área edificável.'],
    [
      'Declared gross envelopes include voids and require professional review.',
      'Os contornos brutos declarados incluem vazios e exigem revisão profissional.',
    ],
    ['Below-datum floors excluded.', 'Pisos abaixo da cota zero excluídos.'],
    [
      'Declare uncovered pools and terraces separately in surfaces.',
      'Declarar piscinas e terraços descobertos nas superfícies exteriores.',
    ],
  ])
  const c = r.checks
  return `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><title>Arqon · ${esc(r.building)}</title>
  <style>body{max-width:850px;margin:4% auto;padding:20px;font:14px/1.5 system-ui;color:#193743}header{border-top:5px solid #08786d;padding-top:12px;letter-spacing:2px;color:#08786d}table{width:100%;border-collapse:collapse}td,th{padding:7px;border-bottom:1px solid #ccd9d8;text-align:left}th{background:#edf5f2}.warn{color:#ac4026}.ok{color:#08786d}small{overflow-wrap:anywhere}tr{break-inside:avoid}@media print{body{margin:0;padding:0;font-size:10pt}}</style>
  <header>ARQON · ESTUDO URBANÍSTICO<br><a href="https://areabranca.pt">by Areabranca</a></header><h1>${esc(r.building)}</h1><p>${esc(r.parcel.reference)}</p>
  <p>Parcela <b>${fmt(r.areaM2)} m²</b> · Implantação <b>${fmt(r.footprintM2)} m²</b> · Construção <b>${fmt(r.grossM2)} m²</b> · Impermeabilização equivalente <b>${fmt(r.sealedM2)} m²</b></p>
  <p>Área após afastamentos ${fmt(r.envelopeM2)} m² · ${r.floorAreas.map((f) => esc(f.floor) + ' ' + fmt(f.areaM2) + ' m²').join(' · ')}</p>
  <h3>Limites do estudo</h3><table><thead><tr><th>Indicador</th><th>Projeto</th><th>Limite</th><th>Resultado</th></tr></thead><tbody>
  ${row('Ocupação do solo', c.coveragePct, '%')}${row('Utilização do solo', c.far)}${row('Impermeabilização', c.sealedPct, '%')}${row('Altura', c.heightM, ' m')}${row('Pisos', c.storeys)}
  ${r.edges.map((e) => row('Afastamento mínimo · ' + e.edge, { actual: e.actualM, limit: e.minimumM, within: e.within }, ' m')).join('')}</tbody></table>
  <p>Vértices em metros · ${r.parcel.boundary.map(([x, y], i) => i + 1 + ' (' + fmt(x) + ' / ' + fmt(y) + ')').join(' · ')}</p>
  <p>${r.parcel.surfaces.map((s) => esc(s.name) + ' ' + fmt(s.areaM2) + ' m² × ' + fmt(s.coefficient)).join(' · ')}</p>
  ${r.warnings.map((w) => '<p class="warn">' + esc(messages.get(w) ?? w) + '</p>').join('')}
  <p>Estimativa a partir dos contornos declarados ou dos compartimentos e paredes dos pisos à cota zero ou superior. A implantação considera a projeção conjunta dos pisos. A altura inclui a cobertura plana. Coeficiente 1 para a implantação e 0 para o solo livre sem indicação.</p>
  <p><b>Limites declarados pelo utilizador. Rever áreas, critérios e instrumentos municipais com o técnico responsável.</b> O estudo não certifica a conformidade urbanística.</p>
  ${
    r.geography && r.parcel.geo
      ? `<section><h2>Georreferenciação · PT-TM06 / ETRS89</h2>
  <p>${esc(r.parcel.geo.reference)} · EPSG:3763 · Origem ${r.parcel.geo.origin.map(fmt).join(' / ')} m · Rotação ${fmt(r.parcel.geo.rotationDeg)}°</p>
  <p>Referência ${fmt(r.parcel.geo.expectedM2 ?? null)} m² · Diferença ${fmt(r.geography.deltaM2)} m² · Tolerância ${fmt(r.parcel.geo.toleranceM2 ?? null)} m² · ${r.geography.withinTolerance === null ? 'Sem comparação' : r.geography.withinTolerance ? 'Dentro da tolerância' : 'Fora da tolerância'}</p>
  <p>Coordenadas E / N (m) · ${r.geography.boundary.map(([x, y], i) => i + 1 + ' (' + fmt(x) + ' / ' + fmt(y) + ')').join(' · ')}</p>
  ${r.geography.intersections.map((c) => '<p>' + esc(c.reference) + ' · ' + fmt(c.areaM2) + ' m² (' + fmt(c.percent) + '%)</p>').join('')}
  <p>Confirmar limites, enquadramento e condicionantes. As interseções são independentes. A comparação de áreas não valida a localização.</p></section>`
      : ''
  }
  ${r.convex ? '' : '<p>Parcela côncava · afastamentos aproximados de forma conservadora nos arcos.</p>'}
  ${r.survey ? surveyHTML(r.survey) : ''}
  ${r.fieldReview ? reviewHTML(r.fieldReview, r.survey) : ''}
  ${r.municipal ? municipalHTML(r.municipal) : ''}
  <small>Revisão SHA-256 · ${esc(r.revision)}</small></html>`
}
