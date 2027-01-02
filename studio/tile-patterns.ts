import {
  defaultPattern,
  validPattern,
  type TilePattern,
  type TilePatterns,
} from '../sdk/tile-layout.js'

// Like display names, these are data attached to the original source IDs.
// A wall finish can cover multiple faces, so each side keeps its own origin.
function* annotations(source: string) {
  for (const match of source.matchAll(
    /^[ \t]*\/\/[ \t]*@tileLayout[ \t]+([^\r\n]+)(?:\r?\n|$)/gm,
  )) {
    try {
      const pair: unknown = JSON.parse(match[1]!)
      if (!Array.isArray(pair) || pair.length !== 2) continue
      const [key, p] = pair
      if (typeof key !== 'string' || !validPattern(p)) continue
      const { xMm, yMm, jointMm, rotation, alignSide } = p
      yield {
        key,
        pattern: {
          xMm,
          yMm,
          jointMm,
          rotation,
          ...(alignSide && key.endsWith('/floor') ? { alignSide } : {}),
        },
        start: match.index!,
        end: match.index! + match[0].length,
      }
    } catch {
      /* Treat unrecognised comments as ordinary source text. */
    }
  }
}

export function tilePatterns(source: string) {
  return new Map(Array.from(annotations(source), (a) => [a.key, a.pattern]))
}

export function samePattern(a: TilePattern, b: TilePattern) {
  return (
    a.xMm === b.xMm &&
    a.yMm === b.yMm &&
    a.rotation === b.rotation &&
    a.jointMm === b.jointMm &&
    a.alignSide === b.alignSide
  )
}

export function patternEdits(source: string, changes: TilePatterns) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const pending = new Map(changes)
  const line = (key: string, p?: TilePattern) => {
    if (!p || samePattern(p, defaultPattern)) return ''
    if (!validPattern(p)) throw Error('Invalid tile layout')
    return '// @tileLayout ' + JSON.stringify([key, p]) + eol
  }
  const edits = []
  for (const { key, start, end } of annotations(source)) {
    if (!changes.has(key)) continue
    edits.push({ start, end, text: line(key, pending.get(key)) })
    pending.delete(key)
  }
  const extra = Array.from(pending, ([key, p]) => line(key, p)).join('')
  if (extra)
    edits.push({
      start: source.length,
      end: source.length,
      text: (source.endsWith('\n') ? '' : eol) + extra,
    })
  return edits
}
