const tag = /^[ \t]*\/\/[ \t]*@pdm\b([^\r\n]*)/gm
export function matchPDM(source: string) {
  const matches = [...source.matchAll(tag)]
  if (matches.length > 1) throw Error('Duplicate @pdm declaration.')
  return matches[0]
}
export function writePDM(source: string, evidence: object | null) {
  const m = matchPDM(source)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const text = evidence ? '// @pdm ' + JSON.stringify(evidence) : ''
  const edit = m
    ? { start: m.index, end: m.index + m[0].length, text }
    : {
        start: source.length,
        end: source.length,
        text: text ? (source.endsWith('\n') ? '' : nl) + text + nl : '',
      }
  if (
    new TextEncoder().encode(source.slice(0, edit.start) + edit.text + source.slice(edit.end))
      .length > 262144
  )
    throw Error('Source exceeds 256 KiB.')
  return edit
}
