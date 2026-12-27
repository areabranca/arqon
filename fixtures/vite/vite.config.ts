import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { arqon } from '../../dist/sdk/vite.js'

const repo = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [arqon()],
  resolve: {
    alias: {
      '@areabranca/arqon/project': repo + '/dist/sdk/query.js',
    },
  },
  server: {
    fs: { allow: [repo] },
  },
})
