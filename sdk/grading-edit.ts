import type { BuildingPad, PadWall, TerrainGrid } from './model.js'
import { declarations } from './source.js'

export type PadInput = Omit<BuildingPad, 'line' | 'endLine'>
function construction({ footing: f, membrane: m, drain: d, thickness }: PadWall) {
  const mm = (v: number) => {
    if (!Number.isSafeInteger(v) || v < 0) throw Error('Review wall dimensions')
    return v + ' mm'
  }
  const face = (v: string) => {
    if (v !== 'inside' && v !== 'outside')
      throw Error('Choose inside or outside relative to the pad')
    return v
  }
  if (f && (f.width < f.inset + thickness || f.depth <= 0))
    throw Error('Footing must carry the full wall')
  if (m && m.thickness <= 0) throw Error('Use positive wall membrane thickness')
  if (
    d &&
    (!Number.isFinite(d.fall) ||
      Math.abs(d.fall) > 100 ||
      d.diameter <= 0 ||
      (d.fabric && !d.gravel))
  )
    throw Error('Review drain dimensions and fall')
  return (
    (f
      ? ' footing (' +
        mm(f.width) +
        ',' +
        mm(f.depth) +
        ') inset ' +
        mm(f.inset) +
        ' embed ' +
        mm(f.embed)
      : '') +
    (m ? ' membrane ' + face(m.face) + ' thickness ' + mm(m.thickness) : '') +
    (d
      ? ' drain ' +
        face(d.face) +
        ' diameter ' +
        mm(d.diameter) +
        ' gravel ' +
        mm(d.gravel) +
        ' fall ' +
        (d.fall !== 0 && Math.abs(d.fall) < 1e-7 ? d.fall.toFixed(12) : d.fall) +
        (d.fabric ? ' geotextile' : '')
      : '')
  )
}
function statement(p: PadInput) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(p.id)) throw Error('Use an ASCII pad name')
  if (
    p.vertexLevels &&
    (!p.boundary ||
      p.vertexLevels.length !== p.boundary.length ||
      p.slope ||
      !p.vertexLevels.every(Number.isSafeInteger))
  )
    throw Error('Use a polygon boundary and one local level per pad vertex')
  const overrides = p.edgeSlopes ?? []
  const xy = p.boundary?.flat() ?? [...p.at, ...p.size]
  if (
    ![...xy, p.level, ...p.walls.map((w) => w.thickness), ...overrides.map((e) => e.edge)].every(
      Number.isSafeInteger,
    ) ||
    ![p.cut, p.fill, ...(p.slope ?? []), ...overrides.flatMap((e) => [e.cut, e.fill])].every(
      Number.isFinite,
    ) ||
    p.walls.some(
      (w) =>
        w.heights &&
        (w.heights.length !== 2 || !w.heights.every((v) => Number.isSafeInteger(v) && v >= 0)),
    ) ||
    p.walls.some((w) =>
      p.boundary ? !/^edge\d+$/.test(w.side) : !['west', 'east', 'south', 'north'].includes(w.side),
    )
  )
    throw Error('Review pad dimensions')
  const pair = ([x, y]: number[]) => '(' + x + ' mm,' + y + ' mm)'
  const shape = p.boundary
    ? 'boundary [' + p.boundary.map(pair).join(', ') + ']'
    : 'at ' + pair(p.at) + ' size ' + pair(p.size)
  const slope = p.slope
    ? ' slope (' +
      p.slope.map((n) => (Math.abs(n) < 1e-7 && n !== 0 ? n.toFixed(12) : String(n))).join(',') +
      ')'
    : ''
  const ratios = (r: { cut: number; fill: number }) => ' cut ' + r.cut + ' fill ' + r.fill
  const edges = overrides.map((e) => ' edge ' + e.edge + ratios(e)).join('')
  const walls = p.walls
    .map(
      (w) =>
        ' retain ' +
        w.side.replace(/^edge/, 'edge ') +
        ' thickness ' +
        w.thickness +
        ' mm' +
        (w.heights ? ' heights ' + pair(w.heights) : '') +
        construction(w),
    )
    .join('')
  const elevations = p.vertexLevels
    ? ' levels [' + p.vertexLevels.map((z) => z + ' mm').join(', ') + ']'
    : ' level ' + p.level + ' mm' + slope
  return 'pad ' + p.id + ' ' + shape + elevations + ratios(p) + edges + walls
}
// Only edit standalone pad declarations. Leave survey and proposed lists byte-identical.
export function editPad(source: string, terrain: TerrainGrid, id: string, next: PadInput | null) {
  const block = declarations(source).find((s) => s.kind === 'terrain' && s.name === terrain.id)
  if (!block) throw Error('Cannot locate terrain block')
  const line = next ? statement(next) : ''
  if (id) {
    const pad = terrain.pads?.find((p) => p.id === id)
    const lines = source.split('\n')
    if (!pad || (next && next.id !== id)) throw Error('Review selected pad')
    const old = lines.slice(pad.line - 1, pad.endLine).join('\n')
    const prefix = old.match(/^([ \t]*)pad\s+([A-Za-z][A-Za-z0-9_]*)\b/)
    const comment = old.match(/[ \t]*\/\/[^\n]*$/)?.[0] ?? ''
    const body = comment ? old.slice(0, -comment.length) : old
    if (
      prefix?.[2] !== id ||
      /\/\/|[{}]|\b(?:pad|buried)\s+\w+\s+(?:at|boundary|water|sewer|power|gas|data|other)\b/.test(
        body.slice(prefix[0].length),
      )
    )
      throw Error('Isolate the pad declaration before editing')
    lines.splice(
      pad.line - 1,
      pad.endLine - pad.line + 1,
      ...(line || comment ? [prefix[1] + line + comment] : []),
    )
    return lines.join('\n')
  }
  if (!next) throw Error('Review selected pad')
  const body = source
    .slice(block.start, block.end)
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length))
  const buried = body.search(/\bburied\s+\w+\s+(?:water|sewer|power|gas|data|other)\s+diameter\b/)
  const at = buried < 0 ? block.end - 1 : block.start + buried
  const prefix = source.slice(0, at)
  const indent = prefix.match(/(?:^|\n)([ \t]*)$/)?.[1]
  return (
    prefix +
    (indent === undefined ? '\n    ' : buried < 0 ? '  ' : '') +
    line +
    '\n' +
    (indent ?? '    ') +
    source.slice(at)
  )
}
