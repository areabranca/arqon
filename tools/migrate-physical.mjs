import { readFileSync, writeFileSync } from 'node:fs'
import { deepStrictEqual } from 'node:assert'
import { compile } from '../dist/sdk/index.js'
import { catchments } from '../dist/sdk/catchments.js'
import { siteWalls } from '../dist/sdk/site-walls.js'
import { skylights } from '../dist/sdk/skylights.js'
import { boundaryText, declaration } from '../dist/sdk/native-physical.js'
import { readParcel } from '../dist/sdk/planning.js'

function model(source) {
  const r = compile(source)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  return r.model
}
function snapshot(m) {
  return [catchments(m), siteWalls(m), skylights(m)].map((rows) =>
    rows
      .map(({ line, spec, ...geometry }) => {
        const normalized =
          'levels' in spec
            ? { trim: 0, ...(spec.edge != null ? { inset: 0 } : {}), gates: [], ...spec }
            : spec
        return { spec: normalized, geometry }
      })
      .sort((a, b) => a.spec.id.localeCompare(b.spec.id)),
  )
}
function migrate(source) {
  const m = model(source)
  const nl = source.includes('\r\n') ? '\r\n' : '\n'
  const lines = source.split(nl)
  const rows = [...catchments(m), ...siteWalls(m), ...skylights(m)].filter((row) =>
    /^\s*\/\/\s*@(skylight|catchment|siteWall)\b/.test(lines[row.line - 1]),
  )
  if (!rows.length) return source
  if (/^[ \t]*\/\/[ \t]*@fieldReview\b/m.test(source))
    throw Error('A field review pins this revision. Prepare a new unreviewed working copy first.')
  const blocks = []
  if (rows.some((r) => r.spec.edge != null) && !m.physicalMm?.siteBoundary.length) {
    const points = readParcel(source).boundary.map((pair) =>
      pair.map((v) => {
        const mm = Math.round(v * 1000)
        if (mm / 1000 !== v) throw Error('Boundary requires sub-mm precision')
        return mm
      }),
    )
    blocks.push(boundaryText(points))
  }
  for (const row of rows) {
    blocks.push(declaration(row.spec))
  }
  const keep = (_, i) => !rows.some((r) => r.line === i + 1)
  const clean = lines.filter(keep).join(nl)
  const close = clean.replace(/\/\/[^\r\n]*/g, (x) => ' '.repeat(x.length)).lastIndexOf('}')
  if (close < 0) throw Error('Missing building end')
  const insertAt =
    blocks[0].startsWith('siteBoundary') && m.physicalMm
      ? Math.min(
          ...[...m.physicalMm.skylights, ...m.physicalMm.siteWalls, ...m.physicalMm.catchments].map(
            (r) =>
              lines
                .slice(0, r.line - 1)
                .filter(keep)
                .reduce((a, t) => a + t.length + nl.length, 0),
          ),
          close,
        )
      : close
  const candidate =
    clean.slice(0, insertAt) +
    nl +
    '  ' +
    blocks.join('\n  ').replaceAll('\n', nl) +
    nl +
    clean.slice(insertAt)
  deepStrictEqual(
    snapshot(model(candidate)),
    snapshot(m),
    'Physical geometry or quantities changed',
  )
  return candidate
}
try {
  const [path, out, ...extra] = process.argv.slice(2)
  if (!path || extra.length)
    throw Error('Use INPUT.arq [NEW.arq]. Without a destination stdout previews the source.')
  const result = migrate(readFileSync(path, 'utf8'))
  if (out) writeFileSync(out, result, { flag: 'wx' })
  else process.stdout.write(result)
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
