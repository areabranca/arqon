import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { createCompiler } from './runtime.js'
import { check, read, mm, plan } from './wall-plan.mjs'
import { readMapping } from './bridge.js'

try {
  const [file, receiptPath, map, libraryPath, out, ...extra] = process.argv.slice(2)
  check(
    out && !extra.length,
    'Use node openings.mjs INPUT.arq WALL-RECEIPT.json mapping.json defaults.json OUTPUT.json',
  )
  const source = read(file)
  const compile = await createCompiler(readFileSync(new URL('./arqon.wasm', import.meta.url)))
  const r = compile(source)
  check(r.success, JSON.stringify(r.diagnostics))
  const receipt = JSON.parse(read(receiptPath)),
    library = JSON.parse(read(libraryPath))
  check(receipt.format === 'arqon.archicad.receipt.v1', 'Expected a wall creation receipt')
  check(
    library.format === 'arqon.archicad.defaults.v1' &&
      typeof library.project === 'string' &&
      library.project.trim(),
    'Capture Archicad defaults in the target project',
  )
  const expected = plan(r.model, source, receipt.floor, JSON.parse(read(map)), true)
  const hosts = new Set()
  const walls = receipt.walls.map(({ guid, ...wall }) => {
    check(
      typeof guid === 'string' &&
        /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(guid) &&
        /[1-9a-f]/i.test(guid) &&
        !hosts.has(guid.toLowerCase()),
      'Invalid or repeated host GUID',
    )
    hosts.add(guid.toLowerCase())
    return wall
  })
  check(
    isDeepStrictEqual({ ...receipt, format: expected.format, walls }, expected),
    'Stale wall receipt. Check floor, wall geometry, IDs, assemblies and deferred openings.',
  )
  const refs = readMapping(source),
    ids = new Set()
  const openings = r.model.floors
    .find((f) => f.name === receipt.floor)
    .walls.flatMap((w) =>
      w.openings.map((o) => {
        const part = library[o.kind]
        check(
          part?.uid && part.name && typeof part.reflected === 'boolean',
          'Missing native default for ' + o.kind,
        )
        const key = receipt.floor + '.' + o.id,
          externalId = refs.get(key)?.externalId ?? key
        check(!ids.has(externalId), 'Repeated opening ID ' + externalId)
        ids.add(externalId)
        check(!o.family || o.family === 'single', 'Only single-leaf defaults supported for ' + key)
        return {
          host: w.id,
          id: o.id,
          kind: o.kind,
          externalId,
          offset: mm(o.offset),
          sill: mm(o.sill),
          width: mm(o.width),
          height: mm(o.height),
          swing: o.swing ?? 'default',
          frame: o.frame == null ? null : mm(o.frame),
        }
      }),
    )
  check(openings.length && openings.length <= 4096, 'Expected 1–4096 deferred openings')
  const data = { format: 'arqon.archicad.openings.v1', receipt, library, openings }
  const bytes = JSON.stringify(data, null, 2) + '\n'
  check(Buffer.byteLength(bytes) <= 4194304, 'Plan exceeds 4 MiB')
  writeFileSync(out, bytes, { flag: 'wx' })
  console.error(
    openings.length +
      ' new openings. Check the captured single-leaf defaults, frame settings and door hand before import. No existing elements will be updated.',
  )
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
