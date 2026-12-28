import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { checked, verify, published, newest } from '../site/distribution.ts'
const portal = 'dist/portal/',
  local = portal + 'website/downloads/',
  assets = portal + 'assets/'
const m = checked(JSON.parse(readFileSync(local + 'manifest.json')))
const marker = 'arqon-manifest-' + m.release + '.json'
assert.deepEqual(readFileSync(local + 'manifest.json'), readFileSync(assets + marker))
const asBytes = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
for (const entry of m.entries) {
  const bytes = readFileSync(local + entry.file)
  assert.deepEqual(bytes, readFileSync(assets + entry.file))
  await verify(entry, asBytes(bytes))
  bytes[1] ^= 1
  await assert.rejects(verify(entry, asBytes(bytes)), /Checksum/)
  await assert.rejects(verify(entry, new ArrayBuffer(1)), /size/)
}
const release = {
  tag_name: 'v' + m.release,
  prerelease: m.release.includes('-'),
  draft: false,
  assets: [
    ...m.entries.map((e) => ({
      name: e.file,
      size: e.bytes,
      digest: 'sha256:' + e.sha256,
      state: 'uploaded',
    })),
    { name: marker, size: 381, state: 'uploaded', digest: 'sha256:' + '1'.repeat(64) },
  ],
}
assert.deepEqual(published(release), m)
assert.equal(published({ ...release, draft: true }), null)
assert.equal(published({ ...release, assets: release.assets.slice(0, -1) }), null)
assert.equal(published({ ...release, assets: release.assets.slice(1) }), null)
const evil = structuredClone(m)
evil.entries[0].file = '../x.rbz'
assert.throws(() => checked(evil))
assert.throws(() => checked({ ...m, release: 'this is not a version' }))
assert.ok(newest('1.0.0-rc.18.10', '1.0.0-rc.18.8.1') < 0)
assert.ok(newest('1.0.0', '1.0.0-rc.99') < 0)
assert.ok(readFileSync(portal + 'website/index.html', 'utf8').includes('#extensions'))
console.log('Portal assets, checksums, invalid files, version order and GitHub discovery passed')
const extension = JSON.parse(readFileSync(local + 'blender.json'))
assert.equal(extension.version, m.release)
assert.equal(extension.file, 'arqon-blender-' + m.release + '.zip')
await verify(extension, asBytes(readFileSync(local + extension.file)))
console.log('Blender installer and portal metadata matched')
const codex = JSON.parse(readFileSync(local + 'codex.json'))
assert.equal(codex.version, m.release)
assert.equal(codex.file, 'arqon-codex-' + m.release + '.zip')
await verify(codex, asBytes(readFileSync(local + codex.file)))
const generator = JSON.parse(readFileSync(local + 'create.json'))
assert.equal(generator.version, m.release)
assert.equal(generator.file, 'arqon-create-' + m.release + '.zip')
await verify(generator, asBytes(readFileSync(local + generator.file)))
const bridge = JSON.parse(readFileSync(local + 'bridge.json'))
assert.equal(bridge.version, m.release)
assert.equal(bridge.file, 'arqon-bridge-' + m.release + '.zip')
await verify(bridge, asBytes(readFileSync(local + bridge.file)))
const zwcad = JSON.parse(readFileSync(local + 'zwcad.json'))
assert.equal(zwcad.version, m.release)
assert.equal(zwcad.file, 'arqon-zwcad-' + m.release + '.zip')
await verify(zwcad, asBytes(readFileSync(local + zwcad.file)))
