import type { BuildingPad, TerrainGrid } from './model.js'
import { declarations } from './source.js'

export type PadInput = Omit<BuildingPad, 'line' | 'endLine'>
function statement(p: PadInput) {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(p.id)) throw Error('Use an ASCII pad name')
  if (
    ![...p.at, ...p.size, p.level, ...p.walls.map((w) => w.thickness)].every(
      Number.isSafeInteger,
    ) ||
    ![p.cut, p.fill].every(Number.isFinite) ||
    p.walls.some((w) => !['west', 'east', 'south', 'north'].includes(w.side))
  )
    throw Error('Review pad dimensions')
  const pair = ([x, y]: number[]) => '(' + x + ' mm,' + y + ' mm)'
  return (
    'pad ' +
    p.id +
    ' at ' +
    pair(p.at) +
    ' size ' +
    pair(p.size) +
    ' level ' +
    p.level +
    ' mm cut ' +
    p.cut +
    ' fill ' +
    p.fill +
    p.walls.map((w) => ' retain ' + w.side + ' thickness ' + w.thickness + ' mm').join('')
  )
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
      /\/\/|[{}]|\b(?:pad|buried)\s+\w+\s+(?:at|water|sewer|power|gas|data|other)\b/.test(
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
