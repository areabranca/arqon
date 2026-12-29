import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readLibrary } from './render-library.mjs'

const tmp = mkdtempSync(join(tmpdir(), 'arqon-lib-'))
try {
  const base = join(tmp, 'catalogue')
  mkdirSync(base)
  const read = (data) => {
    const file = join(base, 'library.json')
    writeFileSync(file, JSON.stringify(data))
    return readLibrary(file, { materials: [{ id: 'Oak' }] })
  }
  writeFileSync(join(tmp, 'outside.png'), 'fixture')
  writeFileSync(join(base, 'oak.png'), 'fixture')
  const ok = read({ maps: { Oak: { color: 'oak.png' } } })
  assert.ok(ok.maps.Oak.color.endsWith('oak.png'))
  writeFileSync(join(base, 'oak.png'), 'changed')
  assert.notEqual(read({ maps: { Oak: { color: 'oak.png' } } }).digest, ok.digest)
  for (const manifest of [
    { maps: { Oak: { color: '../outside.png' } } },
    { maps: { Oak: { color: join(base, 'oak.png') } } },
    { maps: { Oak: { unknown: 'oak.png' } } },
    { maps: { Missing: { color: 'oak.png' } } },
    { environment: 'oak.png' },
    { models: { sofa: 'sofa.glb' } },
  ])
    assert.throws(() => read(manifest))
  const document = JSON.stringify({ meshes: [{}], buffers: [{ uri: '../outside.bin' }] })
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(document.length + 20, 8)
  header.writeUInt32LE(document.length, 12)
  header.write('JSON', 16)
  writeFileSync(join(base, 'sample.glb'), Buffer.concat([header, Buffer.from(document)]))
  assert.throws(() => read({ models: { Stool: 'sample.glb' } }), /self-contained/)
  console.log('Render library paths, IDs, channel mapping, file digests and GLB references checked')
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
