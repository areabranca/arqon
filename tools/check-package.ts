// Exercise the tarball from outside the repository so imports cannot
// accidentally resolve to source files or the project's devDependencies.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'

const temp = mkdtempSync(join(tmpdir(), 'arqon-consumer-'))
try {
  const file = process.argv[2]
  if (!file) throw new Error('Provide an npm tarball')
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--offline', '--no-fund', '--no-audit', resolve(file)],
    { cwd: temp, stdio: 'inherit' },
  )
  const types = readFileSync('tests/public.types.ts', 'utf8').replace(
    '../sdk/index.js',
    '@arqon/core',
  )
  const smoke = `
 const sample=compile('building Example { floor Test { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }')
 if(!sample.success || sample.model.floors[0]?.rooms[0]?.area!==6)throw Error('Unexpected packaged result')
 `
  writeFileSync(join(temp, 'check.ts'), types + smoke)
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
  execFileSync(
    process.execPath,
    [
      tsc,
      '--strict',
      '--noUncheckedIndexedAccess',
      '--exactOptionalPropertyTypes',
      '--module',
      'NodeNext',
      '--target',
      'ES2022',
      '--lib',
      'ES2022',
      'check.ts',
    ],
    { cwd: temp, stdio: 'inherit' },
  )
  execFileSync(process.execPath, ['check.js'], { cwd: temp, stdio: 'inherit' })
  console.log('Packaged types and runtime passed')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
