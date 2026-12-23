import { copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
execFileSync('cargo', ['build', '--release', '--lib', '--target', 'wasm32-unknown-unknown'], {
  stdio: 'inherit',
})
copyFileSync('target/wasm32-unknown-unknown/release/arqon.wasm', 'arqon.wasm')
