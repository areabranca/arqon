// Only change indentation and trailing whitespace. Keep every line and token in place.
export function formatArq(source: string): string {
  let depth = 0
  let quoted = false
  return source
    .split(/(\r\n|\n|\r)/)
    .map((part, i) => {
      if (i % 2) return part
      const inString = quoted
      const text = part.replace(/^[ \t]+/, '')
      const indent = Math.max(0, depth - (text.match(/^}+/)?.[0].length ?? 0))
      for (let j = 0; j < text.length; j++) {
        const c = text[j]
        if (quoted && c === '\\') {
          j++
          continue
        }
        if (c === '"') quoted = !quoted
        if (quoted) continue
        if (c === '/' && text[j + 1] === '/') break
        if (c === '{') depth++
        if (c === '}') depth = Math.max(0, depth - 1)
      }
      if (inString || quoted) return part
      return text ? '  '.repeat(Math.min(indent, 64)) + text.replace(/[ \t]+$/, '') : ''
    })
    .join('')
}
