import { readFileSync, writeFileSync, statSync } from 'node:fs'
import { compile } from '../dist/sdk/index.js'
import { assess, record } from '../dist/sdk/briefing.js'
function load(path) {
  if (statSync(path).size > 4194304) throw Error('Maximum 4 MiB')
  return JSON.parse(readFileSync(path, 'utf8'))
}
function save(path, value) {
  const text = JSON.stringify(value) + '\n'
  if (Buffer.byteLength(text) > 4194304) throw Error('Maximum 4 MiB')
  writeFileSync(path, text, { flag: 'wx', mode: 0o600 })
}
try {
  const [mode, file, action, output, ...extra] = process.argv.slice(2)
  if (
    extra.length ||
    !((mode === 'compare' && file && !action) || (['prepare', 'record'].includes(mode) && output))
  )
    throw Error(
      'Use prepare BRIEF.json LEGUP.json NEW.json, compare CASE.json or record CASE.json ACTION.json NEW.json',
    )
  const b = load(file)
  if (mode === 'compare') console.log(JSON.stringify((await assess(b, compile)).report, null, 2))
  else if (mode === 'prepare') {
    if (b.history || b.legup) throw Error('Use a new briefing without history or embedded versions')
    const legup = load(action)
    const options = b.options.map((o) => {
      const sha256 =
        legup.format === 'arqon.legup.v1'
          ? legup.revisions.find((r) => String(r.id) === o.version)?.sha256
          : legup.versions.find((r) => String(r.id) === o.version)?.document?.sha256
      if (!sha256 || (o.sha256 && o.sha256 !== sha256))
        throw Error('Missing or changed version ' + o.version)
      return { ...o, sha256 }
    })
    const prepared = { ...b, legup, options, history: [] }
    await assess(prepared, compile)
    save(output, prepared)
  } else save(output, await record(b, load(action), compile))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
