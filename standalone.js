import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64')
const lib='node_modules/three/'
const core=read('index.js').replace(/const url[^]+?const \{ instance \}/,
 'const bytes=Uint8Array.from(atob("'+readFileSync('arqon.wasm').toString('base64')+'"),c=>c.charCodeAt(0))\nconst { instance }')
const imports={
 'three-core':data(read(lib+'build/three.core.min.js')),
 three:data(read(lib+'build/three.module.min.js').replaceAll('./three.core.min.js','three-core')),
 controls:data(read(lib+'examples/jsm/controls/OrbitControls.js')),
 walls:data(read('web/walls.js')),
 compiler:data(core)
}
const view=read('web/view.js').replace("'/web/walls.js'","'walls'").replace(/'\/node_modules.*js'/,"'controls'").replace("'/index.js'","'compiler'").replace(/const sample = .*/,()=> 'const sample = '+JSON.stringify(read('examples/courtyard.arq')))
const html=read('web/index.html').split('<script type="importmap">')[0]
writeFileSync('Arqon.html',html+'<!--Copyright 2026 Arqon contributors\n'+read('LICENSE')+'--><!--'+read(lib+'LICENSE')+'--><script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">'+view+'</script></html>')
