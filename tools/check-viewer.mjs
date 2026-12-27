import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// Check exactly what a browser consumer will receive, including the files
// referenced by both modern exports and legacy resolver fields.
export function checkViewer(archive) {
  const files = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8' }).trim().split('\n')
  assert.deepEqual(files.sort(), [
    'package/LICENSE',
    'package/README.md',
    'package/THIRD-PARTY-NOTICES.txt',
    'package/dist/index.js',
    'package/index.d.ts',
    'package/package.json',
  ])
  const read = (file) =>
    execFileSync('tar', ['-xOf', archive, 'package/' + file], { encoding: 'utf8' })
  const viewer = JSON.parse(read('package.json'))
  const core = JSON.parse(readFileSync('package.json', 'utf8'))
  assert.equal(viewer.name, '@areabranca/arqon-viewer')
  assert.equal(viewer.version, core.version)
  assert.equal(viewer.peerDependencies[core.name], core.version)
  assert.equal(viewer.license, core.license)
  assert.equal(viewer.repository.url, core.repository.url)
  assert.equal(viewer.type, 'module')
  assert.equal(viewer.main, './dist/index.js')
  assert.equal(viewer.types, './index.d.ts')
  assert.deepEqual(viewer.exports['.'], { types: viewer.types, import: viewer.main })
  for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.txt'])
    assert.equal(read(file), readFileSync(file, 'utf8'))
  console.log('Viewer package files, license, entry points and core peer verified.')
}
