import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
if (
  pkg.version !== lock.version ||
  pkg.version !== lock.packages[''].version ||
  !readFileSync('Cargo.toml', 'utf8').includes('version = "' + pkg.version + '"')
)
  throw Error('Release versions differ')
for (const [bin, path] of Object.entries(pkg.bin)) {
  if (lock.packages[''].bin[bin] !== path) throw Error('CLI lockfile mismatch ' + bin)
}
const dir = mkdtempSync(join(tmpdir(), 'arqon-verify-'))
try {
  const name = execFileSync(
    'npm',
    ['pack', '--silent', '--ignore-scripts', '--pack-destination', dir],
    { encoding: 'utf8' },
  ).trim()
  const path = join(dir, name)
  execFileSync(process.execPath, ['dist/tools/check-package.js', path], { stdio: 'inherit' })
  for (const f of [path, 'studio/dist/Arqon-Studio.html', 'arqon.wasm']) {
    console.log(createHash('sha256').update(readFileSync(f)).digest('hex'), f === path ? name : f)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
