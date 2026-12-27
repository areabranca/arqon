import { zipSync, unzipSync } from 'fflate'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { versionPattern } from '../site/distribution.ts'
const out = process.argv[2] ?? 'site/dist/downloads'
const { version } = JSON.parse(readFileSync('package.json'))
assert.match(version, versionPattern)
const file = 'arqon-revit-source-' + version + '.zip'
const inputs = {}
const kit = 'dist/revit'
mkdirSync(kit, { recursive: true })
for (const path of ['runtime.js', 'bridge.js', 'arqon.wasm', 'LICENSE', 'snapshot.schema.json'])
  inputs[path] = readFileSync(join('dist/archicad', path))
for (const path of [
  'exchange.mjs',
  'demo.arq',
  'demo.json',
  'README.md',
  'Profile.cs',
  'Commands.cs',
  'Arqon.Revit.csproj',
  'build.ps1',
  'install.ps1',
  'Arqon.addin',
  'tests/Tests.csproj',
  'tests/Program.cs',
])
  inputs[path] = readFileSync(join('extensions/revit', path))
assert.ok(inputs['Arqon.Revit.csproj'].toString().includes('<Version>' + version + '</Version>'))
const zip = zipSync(inputs, { mtime: new Date(2020, 0, 1) })
const extracted = unzipSync(zip)
mkdirSync(join(kit, 'tests'), { recursive: true })
for (const [name, data] of Object.entries(inputs)) {
  assert.ok(data.length && data.equals(extracted[name]))
  writeFileSync(join(kit, name), extracted[name])
}
const dir = mkdtempSync(join(tmpdir(), 'revit-'))
try {
  const run = (...args) =>
    execFileSync(process.execPath, [resolve(kit, 'exchange.mjs'), ...args], {
      cwd: dir,
      stdio: 'pipe',
    })
  const json = (p) => JSON.parse(readFileSync(join(dir, p)))
  run('level', resolve(kit, 'demo.arq'), 'input.json', 'Ground')
  const sample = json('input.json')
  assert.deepEqual(sample, JSON.parse(inputs['demo.json']))
  sample.application = 'Revit'
  for (const [i, e] of sample.elements.entries())
    e.externalId = '12345678-0000-0000-0000-000000000000-0000000' + i
  writeFileSync(join(dir, 'model.json'), JSON.stringify(sample))
  run('source', 'model.json', 'review.arq')
  run('level', 'review.arq', 'out.json', 'Ground')
  assert.deepEqual(json('out.json').elements, sample.elements)
  assert.throws(() => run('source', 'model.json', 'review.arq'))
  assert.throws(() => run('level', 'review.arq', 'bad.json', 'Missing'))
  const wrong = structuredClone(sample)
  wrong.elements[2].host = 'Missing'
  writeFileSync(join(dir, 'bad.json'), JSON.stringify(wrong))
  assert.throws(() => run('source', 'bad.json', 'bad.arq'))
  const edit = (name, value) => {
    const next = structuredClone(sample)
    next.elements[1].max[2] = value
    writeFileSync(join(dir, name), JSON.stringify(next))
  }
  edit('local.json', 2750)
  edit('incoming.json', 2700)
  const partial = structuredClone(sample)
  partial.elements.pop()
  writeFileSync(join(dir,'partial.json'), JSON.stringify(partial))
  assert.throws(() => run('compare','model.json','partial.json','incoming.json'), /Selection IDs differ/)
  const diff = JSON.parse(run('compare', 'model.json', 'local.json', 'incoming.json').toString())
  assert.deepEqual(
    diff.map((x) => x.status),
    ['unchanged', 'conflict', 'unchanged', 'unchanged'],
  )
} finally {
  rmSync(dir, { recursive: true, force: true })
}
mkdirSync(out, { recursive: true })
writeFileSync(join(out, file), zip)
const sha256 = createHash('sha256').update(zip).digest('hex')
writeFileSync(
  join(out, 'revit.json'),
  JSON.stringify({ version, file, bytes: zip.length, sha256 }, null, 2) + '\n',
)
console.log('Revit developer kit, hosted geometry, identity round-trip and conflicts passed')
