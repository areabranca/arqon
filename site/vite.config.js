import { readFileSync } from 'node:fs'
import { notices } from './notices.mjs'
import { defineConfig } from 'vite'
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    {
      name: 'arqon-documents',
      configureServer(server) {
        server.middlewares.use('/notices.txt', (_, res) => {
          res.setHeader('Content-Type', 'text/plain')
          res.end(notices())
        })
      },
      generateBundle() {
        for (const [fileName, source] of [
          ['guide.md', readFileSync('guide.md')],
          ['notices.txt', notices()],
        ])
          this.emitFile({ type: 'asset', fileName, source })
      },
    },
  ],
  server: { fs: { allow: ['..'] } },
  build: {
    target: 'es2022',
    ...(mode === 'offline'
      ? {
          outDir: 'dist/offline',
          assetsInlineLimit: 10000000,
          rolldownOptions: { output: { codeSplitting: false } },
        }
      : {}),
  },
}))
