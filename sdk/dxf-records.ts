// Syntax only. CAD and topography interpret entities and missing units independently.
export const maxBytes = 8 * 1024 * 1024
function check(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason)
}
export type Pair = [number, string]
export function dxfNumber(s: string) {
  check(
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s) && Number.isFinite(+s),
    'Invalid DXF number',
  )
  return +s
}
export function dxfRecords(text: string) {
  check(typeof text === 'string', 'Expected text DXF')
  check(
    text.length <= maxBytes &&
      new TextEncoder().encode(text).length <= maxBytes &&
      !text.includes('\0'),
    'Expected text DXF up to 8 MiB',
  )
  const lines = text
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r\n?|\n/)
  check(lines.length % 2 === 0 && lines.length <= 800000, 'Incomplete or oversized DXF')
  const pairs: Pair[] = []
  for (let i = 0; i < lines.length; i += 2) {
    const code = lines[i]!.trim()
    check(/^\d{1,4}$/.test(code), 'Invalid DXF group')
    if (+code !== 999) pairs.push([+code, lines[i + 1]!.trim()])
  }
  let insunits: number | undefined
  let section = '',
    seen = false,
    ended = false
  const records: Pair[][] = []
  for (let i = 0; i < pairs.length; ) {
    const [code, type] = pairs[i++]!
    check(code === 0 && !ended, 'Invalid DXF structure')
    if (type === 'SECTION') {
      const name = pairs[i++]
      check(!section && name?.[0] === 2 && name[1], 'Invalid section')
      section = name[1]
      if (section === 'ENTITIES') {
        check(!seen, 'Duplicate ENTITIES')
        seen = true
      }
    } else if (type === 'ENDSEC') {
      check(section, 'Unexpected ENDSEC')
      section = ''
      continue
    } else if (type === 'EOF') {
      check(!section, 'Unclosed section')
      ended = true
      continue
    } else check(section && type, 'Missing section or entity type')
    const start = i
    while (i < pairs.length && pairs[i]![0] !== 0) {
      const field = pairs[i++]!
      if (section === 'HEADER' && field[0] === 9 && field[1] === '$INSUNITS') {
        const value = pairs[i]
        check(insunits === undefined && value?.[0] === 70, 'Invalid INSUNITS')
        insunits = dxfNumber(value[1])
      }
    }
    if (section === 'ENTITIES' && type !== 'SECTION') {
      check(records.length < 25000, 'Too many entities')
      records.push(pairs.slice(start - 1, i))
    }
  }
  check(ended && seen, 'Require ENTITIES and EOF')
  return { records, insunits }
}
