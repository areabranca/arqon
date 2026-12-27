import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, dirname } from 'node:path'

const folder = mkdtempSync(join(tmpdir(), 'arqon-examples-'))
const cwd = join(folder, 'integrations')
try {
  for (const file of process.argv.slice(2)) copyFileSync(file, join(folder, basename(file)))
  cpSync('integrations', cwd, {
    recursive: true,
    filter: (path) => !['node_modules', 'dist'].includes(basename(path)),
  })
  const npm = (...args) => execFileSync('npm', args, { cwd, stdio: 'inherit' })
  npm('install', '--package-lock-only', '--ignore-scripts', '--prefer-offline', '--no-fund')
  npm('audit', '--include=dev', '--audit-level=high')
  npm('ci', '--ignore-scripts', '--prefer-offline', '--no-fund')
  copyFileSync(join(cwd, 'package-lock.json'), join(dirname(process.argv[2]), 'examples-lock.json'))
  npm('run', 'node')
  npm('run', 'build')
  if (process.env.ARQON_TEST_OUTPUT)
    cpSync(join(cwd, 'dist'), process.env.ARQON_TEST_OUTPUT, { recursive: true })
} finally {
  rmSync(folder, { recursive: true, force: true })
}
