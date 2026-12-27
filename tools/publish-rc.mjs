// Run from a checkout or from a verified candidate bundle.
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const bundled = existsSync(join(here, 'SHA256SUMS'))
const pkg = JSON.parse(readFileSync(join(here, bundled ? 'core.json' : '../package.json'), 'utf8'))
if (pkg.name !== '@areabranca/arqon' || !/^\d+\.\d+\.\d+-rc\.\d+(?:\.\d+)?$/.test(pkg.version))
  throw Error('Expected an Arqon core RC')
const cwd = bundled ? here : resolve(here, '../dist/release', pkg.version)
const filename = 'areabranca-arqon-' + pkg.version + '.tgz'
const args = process.argv.slice(2)
if (args.length > 1 || args.some((a) => a !== '--publish' && a !== '--dry-run'))
  throw Error('Use --dry-run or --publish')
const publish = args[0] === '--publish'
const registry = '--registry=https://registry.npmjs.org/'
const npm = (...args) =>
  execFileSync('npm', [...args, registry], {
    cwd,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
  })
const bytes = readFileSync(join(cwd, filename))
const hash = createHash('sha256').update(bytes).digest('hex')
if (
  !readFileSync(join(cwd, 'SHA256SUMS'), 'utf8')
    .split(/\r?\n/)
    .includes(hash + '  ' + filename)
)
  throw Error('Unverified core archive')
const meta = JSON.parse(
  execFileSync('tar', ['-xOf', filename, 'package/package.json'], { cwd, encoding: 'utf8' }),
)
if (
  meta.name !== pkg.name ||
  meta.version !== pkg.version ||
  meta.private ||
  meta.publishConfig?.tag !== 'rc' ||
  meta.publishConfig.access !== 'public' ||
  meta.publishConfig.registry
)
  throw Error('Archive metadata mismatch')
console.log(pkg.name + '@' + pkg.version, 'SHA256', hash)
if (publish) console.log('Publishing as', npm('whoami').trim())
execFileSync(
  'npm',
  [
    'publish',
    './' + filename,
    '--ignore-scripts',
    '--tag',
    'rc',
    '--access',
    'public',
    registry,
    ...(publish ? [] : ['--dry-run']),
  ],
  { cwd, stdio: 'inherit' },
)
