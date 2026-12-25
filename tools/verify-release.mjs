import { execFileSync } from 'node:child_process'
import { mkdirSync, copyFileSync, writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs'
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
  execFileSync(process.execPath, ['tools/example-review.mjs', join(dir, 'review')], {
    stdio: 'inherit',
  })
  const name = execFileSync(
    'npm',
    ['pack', '--silent', '--ignore-scripts', '--pack-destination', dir],
    { encoding: 'utf8' },
  ).trim()
  const path = join(dir, name)
  execFileSync(process.execPath, ['dist/tools/check-package.js', path], { stdio: 'inherit' })
  const files = new Map([
    [name, path],
    [`Arqon-Studio-v${pkg.version}.html`, 'studio/dist/Arqon-Studio.html'],
    ['arqon.wasm', 'arqon.wasm'],
  ])
  const sums = []
  for (const [label, source] of files) {
    sums.push(createHash('sha256').update(readFileSync(source)).digest('hex') + '  ' + label)
  }
  console.log(sums.join('\n'))
  if (process.argv[2] === '--bundle') {
    const out = join('dist', 'release', pkg.version)
    mkdirSync(out, { recursive: true })
    for (const [label, source] of files) copyFileSync(source, join(out, label))
    writeFileSync(join(out, 'SHA256SUMS'), sums.join('\n') + '\n')
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
