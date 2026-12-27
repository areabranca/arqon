import { mkdirSync, cpSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createVSIX } from '@vscode/vsce'
const cwd = resolve('../../dist/developer/extension')
mkdirSync(cwd, { recursive: true })
cpSync('../vscode', cwd, { recursive: true })
for (const path of [
  'arqon.wasm',
  'LICENSE',
  'THIRD-PARTY-NOTICES.txt',
  'dist/sdk/runtime.js',
  'dist/sdk/format.js',
]) {
  copyFileSync('../../' + path, cwd + '/' + path.split('/').pop().replace('.js', '.mjs'))
}
await createVSIX({
  cwd,
  packagePath: resolve('../../dist/developer/arqon.vsix'),
  dependencies: false,
  preRelease: true,
})
