// Display names belong to the .arq source, separately from stable model IDs.
export const finishKey = (roomKey: string) => 'finish:' + roomKey

function* annotations(source: string) {
  for (const match of source.matchAll(
    /^[ \t]*\/\/[ \t]*@displayName[ \t]+([^\r\n]+)(?:\r?\n|$)/gm,
  )) {
    try {
      const pair: unknown = JSON.parse(match[1]!)
      if (!Array.isArray(pair) || pair.length !== 2) continue
      const [id, label] = pair
      if (
        typeof id !== 'string' ||
        typeof label !== 'string' ||
        !label.trim() ||
        label.length > 100
      )
        continue
      yield { id, label, start: match.index!, end: match.index! + match[0].length }
    } catch {
      /* Leave unrecognised comments untouched. */
    }
  }
}

export function displayNames(source: string) {
  return new Map(Array.from(annotations(source), ({ id, label }) => [id, label]))
}

export function nameEdits(source: string, key: string, value: string) {
  const name = value.trim()
  if (name.length > 100 || /[\r\n]/.test(name)) throw Error('Invalid element name')
  const existing = Array.from(annotations(source)).filter((a) => a.id === key)
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const text = name ? '// @displayName ' + JSON.stringify([key, name]) + eol : ''
  if (existing.length)
    return existing.map(({ start, end }, i) => ({ start, end, text: i ? '' : text }))
  return text
    ? [
        {
          start: source.length,
          end: source.length,
          text: (source.endsWith('\n') ? '' : eol) + text,
        },
      ]
    : []
}
