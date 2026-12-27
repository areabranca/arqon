import { zipSync, unzipSync } from 'fflate'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const out = process.argv[2] || 'site/dist/downloads'
const { version } = JSON.parse(readFileSync('package.json'))
for (const app of ['bridge', 'create']) {
  const file = 'arqon-' + app + '-' + version + '.zip'
  const tar =
    (app === 'bridge' ? 'areabranca-arqon-bridge-' : 'areabranca-create-arqon-') + version + '.tgz'
  const root = 'dist/' + app + '/'
  const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
  const inputs = {}
  const sums = readFileSync(root + 'SHA256SUMS', 'utf8')
    .trim()
    .split('\n')
  for (const name of app === 'create'
    ? [tar, 'README.md']
    : [tar, 'base.json', 'local.json', 'incoming.json', 'demo.json', 'demo.arq', 'README.md']) {
    const data = readFileSync(root + name)
    assert.ok(sums.includes(hash(data) + '  ' + name))
    inputs[name] = data
  }
  inputs.SHA256SUMS = Buffer.from(
    Object.entries(inputs)
      .map(([name, data]) => hash(data) + '  ' + name + '\n')
      .join(''),
  )
  const bytes = zipSync(inputs, { mtime: new Date(2020, 0, 1) })
  const extracted = unzipSync(bytes)
  for (const [name, data] of Object.entries(inputs)) assert.ok(data.equals(extracted[name]))
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, file), bytes)
  writeFileSync(
    join(out, app + '.json'),
    JSON.stringify({ file, version, bytes: bytes.length, sha256: hash(bytes) }, null, 2),
  )
}
