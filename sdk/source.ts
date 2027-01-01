export interface Span {
  start: number
  end: number
  name: string
  kind: string
  parent?: Span
  template?: string
}
// Index the validated source only. Keep character offsets (including comments)
// in Monaco's UTF-16 coordinate space. Geometry stays owned by the compiler.
export function declarations(text: string) {
  const tokens = Array.from(
    text.matchAll(/\/\/[^\n]*|"[^"\n]*"|[A-Za-z][A-Za-z0-9_]*|[{}]|[^\s]/g),
  ).filter((t) => !t[0].startsWith('//'))
  const spans: Span[] = []
  const stack: (Span | undefined)[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!
    if (t[0] === '}') {
      const span = stack.pop()
      if (span) span.end = t.index + 1
    } else if (t[0] === '{') {
      const instance = tokens[i - 4]?.[0] === 'instance' && tokens[i - 2]?.[0] === 'of'
      const first = tokens[i - (instance ? 4 : 2)]
      const kind = first?.[0] ?? ''
      if (
        !first ||
        ![
          'building',
          'terrain','foundation','crawlspace','ventilation','stormwater','serviceShaft','siteWall','skylight','catchment','roofSheet','drainage',
          'floor',
          'component',
          'instance',
          'room',
          'terrace',
          'pool',
          'wall',
          'form',
          'door',
          'window',
          'stair',
          'beam',
          'column',
          'deck',
          'duct',
          'pipe',
          'box',
          'point',
          'ceiling',
          'underfloor',
          'tiling',
          'shutter',
          'sill',
          'slats',
        ].includes(kind)
      ) {
        stack.push(undefined)
        continue
      }
      const parent = stack.at(-1)
      const span: Span = {
        kind,
        name: tokens[i - (instance ? 3 : 1)]![0],
        start: first.index,
        end: text.length,
        ...(parent ? { parent } : {}),
        ...(instance ? { template: tokens[i - 1]![0] } : {}),
      }
      stack.push(span)
      spans.push(span)
    } else if (t[0] === 'roof' && tokens[i + 1]?.[0] === 'flat') {
      const parent = stack.at(-1)
      if (parent?.kind === 'floor')
        spans.push({
          parent,
          kind: 'roof',
          name: '@roof',
          start: t.index,
          end: text.indexOf('}', t.index),
        })
    }
  }
  return spans
}
