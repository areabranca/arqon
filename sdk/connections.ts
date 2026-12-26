import { declarations } from './source.js'
import { wallIntersections } from './envelope.js'
import type { Result } from './model.js'

// Produce individual edits against exactly this source revision. Only a
// successful recompile with a resolved contact can become an add proposal.
export function connectionEdits(source: string, compile: (s: string) => Result) {
  const before = compile(source)
  if (!before.success) throw Error('Fix the source before editing connections')
  const spans = declarations(source)
  const pairs = wallIntersections(before.model)
  const edits: {
    branch: string
    host: string
    side: string
    remove: boolean
    start: number
    end: number
    text: string
    deltaM3: number
  }[] = []
  let attempts = 0
  for (const floor of before.model.floors) {
    const forms = floor.forms ?? []
    for (const [i, g] of forms.entries()) {
      if (!g.detailing) continue
      const branch = floor.name + '.' + g.id
      const span = spans.find(
        (s) => s.kind === 'form' && s.parent?.name === floor.name && s.name === g.id,
      )
      if (!span) continue
      const part = source.slice(span.start, span.end)
      const masked = part.replace(/\/\/[^\n]*/g, (s) => ' '.repeat(s.length))
      const stop = masked.search(/\b(?:trim|opening)\b|}/)
      if (stop < 0) continue
      function offer(side: string, host: string, start: number, end: number, text: string) {
        if (++attempts > 256) throw Error('More than 256 candidates. Edit a smaller set in source.')
        const next = source.slice(0, start) + text + source.slice(end)
        const r = compile(next)
        if (!r.success) return
        const after = r.model.floors
          .find((f) => f.name === floor.name)
          ?.forms?.find((f) => f.id === g.id)
        if (!after?.detailing) return
        const remove = !text
        if (!remove) {
          const key = floor.name + '.' + host
          if (
            !after.detailing.joins?.some(
              (j) => j.side === side && j.host === host && j.setback > 0,
            ) ||
            wallIntersections(r.model).some(
              (p) => (p.a === branch && p.b === key) || (p.b === branch && p.a === key),
            )
          )
            return
        }
        edits.push({
          branch,
          host,
          side,
          remove,
          start,
          end,
          text,
          deltaM3: after.volume - g.volume,
        })
      }
      for (const side of ['start', 'end']) {
        const join = g.detailing.joins?.find((j) => j.side === side)
        if (join) {
          const match = new RegExp('\\bjoin\\s+' + side + '\\s+' + join.host + '\\b').exec(masked)
          if (match && !part.slice(match.index, match.index + match[0].length).includes('//')) {
            const a = span.start + match.index
            offer(side, join.host, a, a + match[0].length, '')
          }
          continue
        }
        for (const host of forms.slice(0, i)) {
          if (!host.detailing) continue
          const key = floor.name + '.' + host.id
          if (
            !pairs.some((p) => (p.a === key && p.b === branch) || (p.b === key && p.a === branch))
          )
            continue
          const a = span.start + stop
          offer(side, host.id, a, a, ' join ' + side + ' ' + host.id + ' ')
        }
      }
    }
  }
  return edits
}
