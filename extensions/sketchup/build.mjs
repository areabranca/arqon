import { build } from 'vite'
import { readFileSync as read, cpSync, copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const src = 'extensions/sketchup',
  out = resolve('dist/sketchup'),
  stage = out + '/stage'
const { version } = JSON.parse(read('package.json'))
if (!read(src + '/arqon.rb', 'utf8').includes("extension.version = '" + version + "'"))
  throw Error('SketchUp version mismatch')
rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
cpSync(src + '/arqon', stage + '/arqon', { recursive: true })
copyFileSync(src + '/arqon.rb', stage + '/arqon.rb')
for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.txt'])
  copyFileSync(file, stage + '/arqon/' + file)
copyFileSync('node_modules/earcut/LICENSE', stage + '/arqon/LICENSE-earcut.txt')
copyFileSync('packages/bridge/demo.json', stage + '/arqon/demo.json')
await build({
  configFile: false,
  build: {
    target: 'chrome112',
    outDir: stage + '/arqon',
    emptyOutDir: false,
    lib: {
      entry: resolve(src, 'review.ts'),
      formats: ['iife'],
      name: 'ArqonReview',
      fileName: () => 'review.js',
    },
  },
})
const path = out + '/arqon-' + version + '.rbz'
rmSync(path, { force: true })
execFileSync('zip', ['-qXr', path, 'arqon.rb', 'arqon'], { cwd: stage })
console.log(path)
