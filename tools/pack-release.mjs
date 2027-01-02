import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// npm 11 can omit README metadata when publishing a tarball. Populate only
// the disposable manifest, keeping the checked-in README as the single source.
export function packRelease(dir, cwd = '.') {
  const pack = (root, ...args) =>
    JSON.parse(
      execFileSync('npm', ['pack', '--json', '--ignore-scripts', ...args], {
        cwd: root,
        encoding: 'utf8',
      }),
    )[0]
  const planned = pack(cwd, '--dry-run')
  const staging = mkdtempSync(join(dir, 'pack-'))
  for (const { path } of planned.files) {
    const dest = join(staging, path)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(join(cwd, path), dest)
  }
  const file = join(staging, 'package.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  manifest.readmeFilename = 'README.md'
  manifest.readme = readFileSync(join(staging, manifest.readmeFilename), 'utf8')
  const homepage = 'https://arqon.areabranca.pt/'
  if (manifest.homepage !== homepage || !manifest.readme.includes('](' + homepage + ')'))
    throw Error(manifest.name + ' must link to ' + homepage + ' in package.json and README.md')
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n')
  const packed = pack(staging, '--pack-destination', dir)
  const paths = (pkg) =>
    pkg.files
      .map((f) => f.path)
      .sort()
      .join('\n')
  if (packed.filename !== planned.filename || paths(packed) !== paths(planned))
    throw Error('Release staging changed the package file list')
  return packed.filename
}
