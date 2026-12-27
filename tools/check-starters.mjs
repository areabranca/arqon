import { packRelease } from './pack-release.mjs'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, mkdirSync } from 'node:fs'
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
  for (const name of ['node', 'vite', 'react']) {
    const cwd = join(dir, name)
    const args = [cli, name, '--template', name]
    execFileSync(process.execPath, args, { cwd: dir })
    assert.equal(spawnSync(process.execPath, args, { cwd: dir }).status, 1)
    assert.equal(
      readFileSync(join(cwd, 'house.arq'), 'utf8'),
      readFileSync('examples/courtyard.arq', 'utf8'),
    )
    for (const step of ['setup', 'check', 'build'])
      console.log(name, step, npm(cwd, 'run', step).trim().slice(-110))
  }
  for (const args of [['../unsafe'], ['bad', '--template', 'unknown']])
    assert.equal(spawnSync(process.execPath, [cli, ...args], { cwd: dir }).status, 1)
} finally {
  rmSync(dir, { force: true, recursive: true })
}
