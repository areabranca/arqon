import type { RainNetwork, RoofDrain, RoofSheet, ServiceRoute } from './model.js'
import type { StormSpec } from './stormwater.js'

export function stormSpec(n: RainNetwork): StormSpec {
  return {
    roof: n.roof,
    nodes: n.nodes.map((v) =>
      v.protects === null ? [v.id, v.kind, ...v.point] : [v.id, v.kind, ...v.point, v.protects],
    ),
    links: n.pipes.map((p) => [p.from, p.to, p.diameter]),
    blocked: n.blocked,
    ...(n.rain === null ? {} : { rain: n.rain }),
    ...(n.boxes.length
      ? {
          boxes: n.boxes.map(({ basin, ...q }) => ({
            ...q,
            ...(basin
              ? { basin: basin.id, areaM2: basin.areaM2, coefficient: basin.coefficient }
              : {}),
          })),
        }
      : {}),
  }
}
const mm = (v: number) => v + ' mm'
const point = (p: number[]) => '(' + p.map(mm).join(', ') + ')'
const list = (s: string[]) => '[' + s.join(', ') + ']'
const block = (tag: string, id: string, lines: string[]) =>
  tag + ' ' + id + ' {\n    ' + lines.join('\n    ') + '\n  }'
export function networkText(spec: StormSpec, routes: ServiceRoute[] = []) {
  return block('stormwater', spec.roof, [
    ...spec.nodes.map(
      ([id, kind, x, y, z, n]) =>
        'node ' +
        id +
        ' ' +
        kind +
        ' at ' +
        point([x, y, z]) +
        (n === undefined ? '' : ' protects ' + n),
    ),
    ...spec.links.map(([from, to, d]) => {
      const r = routes.find((v) => v.from === from)
      return (
        'pipe ' +
        (r?.id ?? 'Run_' + from) +
        ' from ' +
        from +
        ' to ' +
        to +
        ' diameter ' +
        mm(d) +
        ' mount ' +
        (r?.mode ?? 'unspecified') +
        (r?.host ? ' ' + r.host : '') +
        (r?.clearance ? ' clearance ' + mm(r.clearance) : '')
      )
    }),
    ...(spec.boxes ?? []).map(
      (b) =>
        'box ' +
        b.node +
        ' size ' +
        mm(b.size) +
        ' wall ' +
        mm(b.wall) +
        ' rim ' +
        mm(b.rim) +
        ' bottom ' +
        mm(b.bottom) +
        Object.entries(b.inverts)
          .map(([k, v]) => ' invert ' + k + ' ' + mm(v))
          .join('') +
        (b.basin
          ? ' basin ' + b.basin + ' area ' + b.areaM2 + ' m2 coefficient ' + b.coefficient
          : ''),
    ),
    ...(spec.blocked?.length ? ['blocked ' + list(spec.blocked)] : []),
    ...(spec.rain === undefined ? [] : ['rain ' + spec.rain + ' mm/h']),
  ])
}
type Sheet = Omit<RoofSheet, 'line' | 'endLine' | 'range' | 'lap'> & {
  range?: number[] | null
  lap?: number
}
export function sheetText(s: Sheet) {
  return block('roofSheet', s.id, [
    'host ' + s.host + ' material ' + s.material + ' thickness ' + mm(s.mm),
    'path ' + list(s.path.map(point)),
    'strips ' +
      list(s.strips.map(point)) +
      (s.range ? ' range ' + point(s.range) : '') +
      ' lap ' +
      mm(s.lap ?? 0),
  ])
}
export function drainText(s: Omit<RoofDrain, 'line' | 'endLine'>) {
  return block('drainage', s.roof, [
    'slope ' + s.slope + ' gutterSlope ' + s.gutterSlope,
    'low ' + mm(s.low) + ' outlet ' + (s.outlet === null ? 'none' : mm(s.outlet)),
    'width ' + mm(s.width) + ' diameter ' + mm(s.diameter) + ' discharge ' + mm(s.discharge),
  ])
}
export function replaceRouting(source: string, tag: string, id: string, text: string) {
  const sep = source.includes('\r\n') ? '\r\n' : '\n'
  const masked = source.replace(/\/\/[^\r\n]*/g, (x) => ' '.repeat(x.length))
  const found = new RegExp('\\b' + tag + '\\s+' + id + '\\s*\\{[^{}]*\\}').exec(masked)
  if (!found) throw Error('Missing native declaration')
  const a = found.index,
    b = a + found[0].length
  const notes = source.slice(a, b).match(/\/\/[^\r\n]*/g) ?? []
  return source.slice(0, a) + [...notes, text].join('\n  ').replaceAll('\n', sep) + source.slice(b)
}
