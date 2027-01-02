import { createHash } from 'node:crypto'
import { packRelease } from './pack-release.mjs'
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync, copyFileSync, mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'arqon-create-'))
const npm = (cwd, ...args) => execFileSync('npm', args, { cwd, encoding: 'utf8' })
const output = resolve('dist/developer')
mkdirSync(output, { recursive: true })
try {
  const tar = packRelease(dir, 'packages/create-arqon')
  copyFileSync(join(dir, tar), join(output, tar))
  npm(dir, 'install', '--ignore-scripts', '--offline', join(output, tar))
  const cli = join(dir, 'node_modules/@areabranca/create-arqon/index.mjs')
  assert.equal(
    JSON.parse(
      readFileSync(join(dir, 'node_modules/@areabranca/create-arqon/package.json'), 'utf8'),
    ).readme,
    readFileSync('packages/create-arqon/README.md', 'utf8'),
  )
  const names = ['vite', 'react', 'node', 'team', 'bridge', 'codex']
  assert.deepEqual(
    execFileSync(process.execPath, [cli, '--list'], { encoding: 'utf8' }).trim().split('\n'),
    names,
  )
  for (const name of names) {
    const cwd = join(dir, name)
    const args = [cli, name, '--template', name, ...(name === 'team' ? ['--bridge'] : [])]
    execFileSync(process.execPath, args, { cwd: dir })
    assert.equal(spawnSync(process.execPath, args, { cwd: dir }).status, 1)
    if (name !== 'team')
      assert.equal(
        readFileSync(join(cwd, 'house.arq'), 'utf8'),
        readFileSync('examples/courtyard.arq', 'utf8'),
      )
    for (const step of ['setup', 'check', 'build'])
      console.log(name, step, npm(cwd, 'run', step).trim().slice(-110))
    if (['team', 'codex'].includes(name)) {
      assert.match(readFileSync(join(cwd, 'AGENTS.md'), 'utf8'), /areabranca-arqon/)
      const message = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params })
      const input =
        [
          message(1, 'tools/list', {}),
          message(2, 'tools/call', { name: 'read_project', arguments: {} }),
        ].join('\n') + '\n'
      const [list, read] = execFileSync('npm', ['run', '--silent', 'mcp'], {
        cwd,
        input,
        encoding: 'utf8',
      })
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l).result)
      assert.ok(list.tools.some((t) => t.name === 'propose_changes'))
      assert.equal(read.isError, false)
      assert.ok(JSON.parse(read.content[0].text).floors.length)
    }
  }
  execFileSync(process.execPath, [cli, 'basic', '--mcp'], { cwd: dir })
  const config = JSON.parse(readFileSync(join(dir, 'basic/package.json')))
  assert.ok(config.scripts.mcp && config.dependencies.vite)
  for (const args of [
    ['bad', '--template', 'vite', '--template', 'node'],
    ['con'],
    ['../unsafe'],
    ['bad', '--template', 'unknown'],
  ])
    assert.equal(spawnSync(process.execPath, [cli, ...args], { cwd: dir }).status, 1)
  const kit = resolve('dist/create')
  mkdirSync(kit, { recursive: true })
  const core = JSON.parse(readFileSync('package.json'))
  assert.equal(tar, 'areabranca-create-arqon-' + core.version + '.tgz')
  copyFileSync(join(dir, tar), join(kit, tar))
  copyFileSync('tools/publish-rc.mjs', join(kit, 'publish-rc.mjs'))
  copyFileSync('packages/create-arqon/README.md', join(kit, 'README.md'))
  writeFileSync(
    join(kit, 'core.json'),
    JSON.stringify({ name: core.name, version: core.version }) + '\n',
  )
  writeFileSync(
    join(kit, 'SHA256SUMS'),
    [tar, 'core.json', 'publish-rc.mjs', 'README.md']
      .map(
        (n) =>
          createHash('sha256')
            .update(readFileSync(join(kit, n)))
            .digest('hex') +
          '  ' +
          n +
          '\n',
      )
      .join(''),
  )
} finally {
  rmSync(dir, { force: true, recursive: true })
}
