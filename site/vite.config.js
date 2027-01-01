import { readFileSync } from 'node:fs'
import { notices } from './notices.mjs'
import { defineConfig } from 'vite'
const resources = [
  ...['topography.dxf','topography-controls.csv','topography-2026-09-10.xyz','topography-2026-12-10.csv'].map(name=>['models/'+name,readFileSync('../examples/'+name)]),
  ...['pdm', 'licenciamento-pt', 'topography', 'terrain', 'perimeter', 'foundations', 'crawlspace', 'ventilation', 'routing', 'native-elements', 'directives'].map((id) => [
    id + '.md',
    readFileSync('../docs/' + id + '.md', 'utf8')
      .replaceAll('../examples/', './models/')
      .replaceAll('../rfcs/', 'https://github.com/areabranca/arqon/blob/main/rfcs/'),
  ]),
  ...[
    'terrain',
    'terrain-tin',
    'terrain-grading',
    'terrain-polygon',
    'terrain-multislope',
    'terrain-walls',
    'licensing',
    'pdm-ovar','pdm-gaia','pdm-porto',
    'terrain-excavation',
    'terrain-wall-details',
    'perimeter',
    'foundations',
    'crawlspace',
    'wc-extraction',
    'single-flow',
    'ventilation',
    'route-installation',
    'native-gullies',
    'native-skylights',
    'native-site-walls',
    'native-drainage',
    'native-stormwater',
    'native-rainfall',
  ].map((id) => ['models/' + id + '.arq', readFileSync('../examples/' + id + '.arq')]),
]
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    {
      name: 'arqon-documents',
      configureServer(server) {
        for (const [path, data] of resources)
          server.middlewares.use('/' + path, (_, res) => {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8')
            res.end(data)
          })
        server.middlewares.use('/notices.txt', (_, res) => {
          res.setHeader('Content-Type', 'text/plain')
          res.end(notices())
        })
      },
      generateBundle() {
        for (const [fileName, source] of [
          ['guide.md', readFileSync('guide.md')],
          ...resources,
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
