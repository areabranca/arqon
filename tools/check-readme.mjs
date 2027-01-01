import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

export function checkReadmeLinks(md, name) {
  for (const [, url] of md.matchAll(/\]\(([^)]+)\)/g)) {
    assert.match(url, /^https:\/\//, name + ' README needs an HTTPS link: ' + url)
    const local = url.match(
      /^https:\/\/github.com\/areabranca\/arqon\/(?:tree|blob)\/main\/([^#]+)/,
    )
    if (local) assert.ok(existsSync(local[1]), 'Missing README target ' + url)
  }
}

// Use the clean consumer installation, including its exact peer dependency.
export function checkReadme(cwd) {
  function read(name, source) {
    const installed = join(cwd, 'node_modules', name)
    const md = readFileSync(join(installed, 'README.md'), 'utf8')
    const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
    assert.equal(manifest.readmeFilename, 'README.md')
    assert.equal(manifest.readme, md, name + ' missing or stale README metadata')
    assert.equal(md, readFileSync(source, 'utf8'), name + ' README differs from source')
    assert.ok(md.startsWith('# ') && md.includes(name), name + ' missing introduction')
    checkReadmeLinks(md, name)
    return md
  }
  const md = read('@areabranca/arqon', 'README.md')
  const viewer = read('@areabranca/arqon-viewer', 'packages/viewer/README.md')
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  assert.equal(md.split('\n')[0], '# Arqon by Areabranca')
  assert.ok(md.includes('npm install --save-exact @areabranca/arqon@rc'))
  const install = `npm install --save-exact @areabranca/arqon@${version} @areabranca/arqon-viewer@${version}`
  assert.ok(md.includes(install) && viewer.includes(install), 'Update the public install commands')
  for (const name of ['arqon', 'arqon-viewer'])
    assert.ok(viewer.includes('areabranca-' + name + '-' + version + '.tgz'))
  const extract = (text) => {
    const match = text.match(/```ts\n([\s\S]+?)\n```/)
    assert.ok(match, 'Missing TypeScript quick start')
    return match[1]
  }
  writeFileSync(join(cwd, 'room.mts'), extract(md))
  writeFileSync(join(cwd, 'viewer.mts'), extract(viewer))
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
  execFileSync(
    process.execPath,
    [
      tsc,
      '--strict',
      '--noUncheckedIndexedAccess',
      '--module',
      'NodeNext',
      '--target',
      'ES2022',
      '--noEmit',
      'room.mts',
      'viewer.mts',
    ],
    { cwd, stdio: 'inherit' },
  )
  const output = execFileSync(process.execPath, ['--experimental-strip-types', 'room.mts'], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(output.trim().replaceAll('\r\n', '\n'), '12\ntrue')
  console.log('Packed READMEs passed. TypeScript, 12 m² and IFCSPACE verified.')
}
