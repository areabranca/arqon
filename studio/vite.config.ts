import { codexLocal } from './codex-local.ts'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
process.env.VITE_STUDIO_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version
export default defineConfig(({ mode, command }) => ({
  plugins: mode === 'codex' && command === 'serve' ? [codexLocal()] : [],
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  server: {
    ...(mode === 'codex' ? { host: '127.0.0.1', cors: false } : {}),
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 10000000,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
}))
