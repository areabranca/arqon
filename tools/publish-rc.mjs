// Run from a checkout or from a verified candidate bundle.
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const bundled = existsSync(join(here, 'SHA256SUMS'))
const pkg = JSON.parse(readFileSync(join(here, bundled ? 'core.json' : '../package.json'), 'utf8'))
if (pkg.name !== '@areabranca/arqon' || !/^\d+\.\d+\.\d+-rc\.\d+(?:\.\d+){0,2}$/.test(pkg.version))
  throw Error('Expected an Arqon core RC')

const args = process.argv.slice(2)
const viewer = args.includes('--viewer')
const bridge = args.includes('--bridge')
const cwd = bundled
  ? here
  : bridge
    ? resolve(here, '../dist/bridge')
    : resolve(here, '../dist/release', pkg.version)
const mode = args.filter((a) => a !== '--viewer' && a !== '--bridge')
if (
  (viewer && bridge) ||
  mode.length > 1 ||
  args.length !== mode.length + Number(viewer) + Number(bridge) ||
  mode.some((a) => !['--stage', '--dry-run'].includes(a))
)
  throw Error('Use [--viewer or --bridge] [--dry-run or --stage]. Direct publication is disabled.')
const stage = mode[0] === '--stage'
const name = bridge ? '@areabranca/arqon-bridge' : viewer ? '@areabranca/arqon-viewer' : pkg.name
const filename = name.slice(1).replace('/', '-') + '-' + pkg.version + '.tgz'
if (!existsSync(join(cwd, filename)))
  throw Error(
    bridge
      ? 'Run npm run build:bridge or extract the complete Bridge kit.'
      : 'Missing archive. Run npm run release:bundle or extract the complete kit.',
  )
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
  throw Error('Unverified archive')
const meta = JSON.parse(
  execFileSync('tar', ['-xOf', filename, 'package/package.json'], { cwd, encoding: 'utf8' }),
)
if (
  meta.name !== name ||
  (viewer && meta.peerDependencies?.[pkg.name] !== pkg.version) ||
  meta.readmeFilename !== 'README.md' ||
  !meta.readme ||
  meta.readme !==
    execFileSync('tar', ['-xOf', filename, 'package/README.md'], { cwd, encoding: 'utf8' }) ||
  meta.version !== pkg.version ||
  meta.private ||
  meta.publishConfig?.tag !== 'rc' ||
  meta.publishConfig.access !== 'public' ||
  meta.publishConfig.registry
)
  throw Error('Archive metadata mismatch')
console.log(name + '@' + pkg.version, 'SHA256', hash)
if (
  stage &&
  viewer &&
  npm('view', pkg.name + '@' + pkg.version, 'version', '--prefer-online').trim() !== pkg.version
)
  throw Error('The matching core must be public first')
execFileSync(
  'npm',
  [
    'stage',
    'publish',
    './' + filename,
    '--ignore-scripts',
    '--tag',
    'rc',
    '--access',
    'public',
    registry,
    ...(stage ? [] : ['--dry-run']),
  ],
  { cwd, stdio: 'inherit' },
)
