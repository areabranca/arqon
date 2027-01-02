// Run from a checkout or from a verified candidate bundle.
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url))
const bundled = existsSync(join(here, 'SHA256SUMS'))
const pkg = JSON.parse(readFileSync(join(here, bundled ? 'core.json' : '../package.json'), 'utf8'))
if (pkg.name !== '@areabranca/arqon' || !/^\d+\.\d+\.\d+-rc\.\d+(?:\.\d+){0,2}$/.test(pkg.version))
  throw Error('Expected an Arqon core RC')

const args = process.argv.slice(2)
const targets = {
  '--viewer': ['@areabranca/arqon-viewer', '../dist/release/' + pkg.version],
  '--bridge': ['@areabranca/arqon-bridge', '../dist/bridge'],
  '--create': ['@areabranca/create-arqon', '../dist/create'],
}
const flags = args.filter((a) => Object.hasOwn(targets, a))
const mode = args.filter((a) => !Object.hasOwn(targets, a))
if (flags.length > 1 || mode.length > 1 || mode.some((a) => !['--stage', '--dry-run'].includes(a)))
  throw Error('Use one of --viewer, --bridge or --create and either --stage or --dry-run.')
const viewer = flags[0] === '--viewer'
const bridge = flags[0] === '--bridge'
const stage = mode[0] === '--stage'
const [name, folder] = flags.length
  ? targets[flags[0]]
  : [pkg.name, '../dist/release/' + pkg.version]
const cwd = bundled ? here : resolve(here, folder)
const filename = name.slice(1).replace('/', '-') + '-' + pkg.version + '.tgz'
if (!existsSync(join(cwd, filename)))
  throw Error(
    flags[0] === '--create'
      ? 'Run npm run build:starters or extract the complete create-arqon kit.'
      : bridge
        ? 'Run npm run build:bridge or extract the complete Bridge kit.'
        : 'Missing archive. Run npm run release:bundle or extract the complete kit.',
  )
const registry = '--registry=https://registry.npmjs.org/'
function npm(...args) {
  const result = spawnSync('npm', [...args, registry], {
    cwd,
    encoding: 'utf8',
    stdio: ['inherit', args[0] === 'view' ? 'pipe' : 'inherit', 'pipe'],
  })
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.error) throw result.error
  if (result.status !== 0) {
    if (/\b(?:E401|ENEEDAUTH)\b/.test(result.stderr)) {
      console.error(`Sign in to npm with an account that can publish under @areabranca.
  npm login --auth-type=web ${registry}
  npm whoami ${registry}
Check for an existing submission before retrying.
  npm stage list ${name} ${registry}`)
    }
    process.exit(result.status ?? 1)
  }
  return result.stdout
}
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
npm(
  'stage',
  'publish',
  './' + filename,
  '--ignore-scripts',
  '--tag',
  'rc',
  '--access',
  'public',
  ...(stage ? [] : ['--dry-run']),
)
if (!stage) console.log('Dry run complete. No package was submitted to npm.')
