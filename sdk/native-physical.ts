import type { CatchmentSpec, RoofOpeningSpec, SiteWallSpec, Model } from './model.js'

type Spec = CatchmentSpec | RoofOpeningSpec | (Omit<SiteWallSpec, 'trim'> & { trim?: number })
const mm = (v: number) => v + ' mm'
const list = (v: (string | number)[]) => '[' + v.join(', ') + ']'
const point = (p: number[]) => '(' + p.map(mm).join(', ') + ')'
export const boundaryText = (points: number[][]) => 'siteBoundary ' + list(points.map(point))

export function declaration(s: Spec) {
  const block = (tag: string, fields: string[]) =>
    tag + ' ' + s.id + ' {\n    ' + fields.join('\n    ') + '\n  }'
  if ('roof' in s)
    return block('skylight', [
      'host ' + s.roof,
      'at ' + point([s.x, s.y]),
      'size ' + point([s.width, s.length]),
      'curb ' +
        mm(s.curb) +
        ' insulation ' +
        mm(s.insulation) +
        ' flashing ' +
        mm(s.flashing) +
        (s.open === undefined ? '' : s.open ? ' open' : ' fixed'),
    ])
  if ('faces' in s)
    return block('catchment', [
      'floor ' + s.floor + ' thickness ' + mm(s.mm),
      'points ' + list(s.points.map(point)),
      'faces ' + list(s.faces.map((p) => '(' + p.join(', ') + ')')),
      'outlets ' + list(s.outlets),
    ])
  return block('siteWall', [
    'floor ' + s.floor + ' kind ' + s.kind,
    s.line
      ? 'from ' + point(s.line[0]) + ' to ' + point(s.line[1])
      : 'edge ' + s.edge + ' inset ' + mm(s.inset ?? 0),
    'trim ' + mm(s.trim ?? 0) + ' levels ' + list(s.levels.map(mm)),
    'height ' + mm(s.height) + ' thickness ' + mm(s.width),
    'post ' + mm(s.post) + ' spacing ' + mm(s.spacing),
    'footing ' +
      point(s.footing) +
      ' cap ' +
      mm(s.cap) +
      (s.retained == null ? '' : ' retained ' + mm(s.retained)),
    ...(s.gates ?? []).map((g) => 'gate ' + g.type + ' at ' + mm(g.at) + ' width ' + mm(g.width)),
  ])
}

// Native specs and legacy directives feed exactly the same geometry builders.
export function* physicalRows(
  m: Model,
  source: string,
  tag: 'catchment' | 'siteWall' | 'skylight',
) {
  const p = m.physicalMm
  const native =
    tag === 'siteWall' ? p?.siteWalls : tag === 'skylight' ? p?.skylights : p?.catchments
  const pattern = new RegExp('^\\s*//\\s*@' + tag + '\\b(.*)$')
  for (const [i, t] of source.split('\n').entries()) {
    const match = t.match(pattern)
    if (match) yield { i, read: () => JSON.parse(match[1]!) }
  }
  for (const r of native ?? []) yield { i: r.line - 1, read: () => r.spec }
}

// Only replace the declaration, including when several blocks share a line.
export function editPhysical(source: string, line: number, spec: Spec) {
  const tag = 'roof' in spec ? 'skylight' : 'faces' in spec ? 'catchment' : 'siteWall'
  const sep = source.includes('\r\n') ? '\r\n' : '\n'
  const lines = source.split(sep)
  const old = lines[line - 1]!
  if (old.trimStart().startsWith('//')) {
    lines[line - 1] = '// @' + tag + ' ' + JSON.stringify(spec)
    return lines.join(sep)
  }
  const masked = source.replace(/\/\/[^\r\n]*/g, (x) => ' '.repeat(x.length))
  const start = lines.slice(0, line - 1).reduce((n, t) => n + t.length + sep.length, 0)
  const re = new RegExp('\\b' + tag + '\\s+' + spec.id + '\\s*\\{[^{}]*\\}')
  const found = re.exec(masked.slice(start))
  if (!found || found.index >= old.length) throw Error('Stale physical declaration')
  const a = start + found.index,
    b = a + found[0].length
  const notes = source.slice(a, b).match(/\/\/[^\r\n]*/g) ?? []
  return (
    source.slice(0, a) +
    [...notes, declaration(spec)].join('\n  ').replaceAll('\n', sep) +
    source.slice(b)
  )
}
