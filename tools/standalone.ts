import { readFileSync, writeFileSync } from 'node:fs'
const read = (path: string) => readFileSync(path, 'utf8')
const moduleURL = (source: string) =>
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const lib = 'node_modules/three/'
const wasm = readFileSync('arqon.wasm').toString('base64')
const imports = {
  earcut: moduleURL(read('node_modules/earcut/src/earcut.js')),
  '#forms':moduleURL(read('dist/sdk/forms.js')),
  '#section':moduleURL(read('dist/web/section.js')),
  'three-core': moduleURL(read(lib + 'build/three.core.min.js')),
  three: moduleURL(
    read(lib + 'build/three.module.min.js').replaceAll('./three.core.min.js', 'three-core'),
  ),
  'three/addons/controls/OrbitControls.js': moduleURL(
    read(lib + 'examples/jsm/controls/OrbitControls.js'),
  ),
  '#services': moduleURL(read('dist/sdk/services.js')),
  '#interior': moduleURL(read('dist/sdk/interior.js').replace('./services.js', '#services')),
  '#installation': moduleURL(
    read('dist/sdk/installation.js')
      .replace('./services.js', '#services')
      .replace('./interior.js', '#interior'),
  ),
  '#surfaces': moduleURL(read('dist/sdk/surfaces.js')),
  '#labels': moduleURL(read('dist/web/labels.js').replace('./locale.js', '#locale')),
  '#coordination': moduleURL(
    read('dist/sdk/coordination.js').replace('./services.js', '#services'),
  ),
  '#locale': moduleURL(read('dist/web/locale.js')),
  '#study-view': moduleURL(read('dist/web/study-view.js')),
  '#tile-angle': moduleURL(read('dist/sdk/tile-angle.js')),
  '#tile-material': moduleURL(
    read('dist/web/tile-material.js').replace('../sdk/tile-angle.js', '#tile-angle'),
  ),
  '#viewer': moduleURL(
    read('dist/web/view.js')
      .replace('../sdk/forms.js','#forms').replace('./section.js','#section')
      .replace('./study-view.js', '#study-view')
      .replace('./tile-material.js', '#tile-material')
      .replace('../sdk/tile-angle.js', '#tile-angle')
      .replace('../sdk/coordination.js', '#coordination')
      .replace('../sdk/services.js', '#services')
      .replace('../sdk/installation.js', '#installation')
      .replace('./labels.js', '#labels')
      .replace('../sdk/surfaces.js', '#surfaces')
      .replace('../sdk/details.js', '#details')
      .replace('./locale.js', '#locale'),
  ),
  '#runtime': moduleURL(read('dist/sdk/runtime.js')),
  '#details': moduleURL(read('dist/sdk/details.js')),
}
const html = read('web/index.html').split('<script type="importmap">')[0]
const sample = JSON.stringify([
  read('examples/components.arq'),
  read('examples/materials.arq'),
]).replaceAll('<', '\\u003c')
const entry = read('dist/web/offline.js').replace('./locale.js', '#locale')
const assets =
  '<script type="application/octet-stream" id="wasm">' +
  wasm +
  '</script><script type="application/json" id="sample">' +
  sample +
  '</script>'
writeFileSync(
  'Arqon.html',
  html +
    assets +
    '<!--Copyright 2026 Arqon contributors\n' +
    read('LICENSE') +
    '--><!--' +
    read('THIRD-PARTY-NOTICES.txt') +
    read(lib + 'LICENSE') +
    '--><script type="importmap">' +
    JSON.stringify({ imports }) +
    '</script><script type="module">' +
    entry +
    '</script></html>',
)
