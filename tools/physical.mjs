import { readFileSync, writeFileSync } from 'node:fs'
import { compile, revision } from '../dist/sdk/index.js'
import { thermal, insulation } from '../dist/sdk/thermal.js'
import { connections, footings } from '../dist/sdk/supports.js'
import { physical } from '../dist/sdk/physical.js'
import { choices, facade } from '../dist/sdk/facade.js'
import { build } from 'vite'
const [path, out] = process.argv.slice(2)
if (!path?.endsWith('.arq') || !out?.match(/\.(json|html)$/))
  throw Error('Use source.arq study.html or variant.arq parts.json')
const source = readFileSync(path, 'utf8')
function checked(text) {
  const r = compile(text)
  if (!r.success) throw Error(JSON.stringify(r.diagnostics))
  return r.model
}
const base = checked(source),
  pads = footings(source)
if (out.endsWith('.thermal.json')) {
  writeFileSync(
    out,
    JSON.stringify({
      revision: await revision(source),
      thermal: thermal(base, insulation(source)),
    }),
    { flag: 'wx' },
  )
} else if (out.endsWith('.supports.json')) {
  writeFileSync(
    out,
    JSON.stringify({ revision: await revision(source), connections: connections(base, pads) }),
    { flag: 'wx' },
  )
} else if (out.endsWith('.json')) {
  const data = physical(base)
  if (!data.count) throw Error('Use tools/facade.mjs to generate a supported variant first')
  writeFileSync(
    out,
    JSON.stringify({
      ...data,
      connections: connections(base, pads),
      revision: await revision(source),
    }),
    { flag: 'wx' },
  )
} else {
  const areas = out.endsWith('.bearings.html'),
    heat = out.endsWith('.thermal.html')
  const models = heat
    ? { original: base }
    : Object.fromEntries(
        choices.map((k) => {
          const m = checked(facade(source, k))
          if (!physical(m).count) throw Error('No supported wall for ' + k)
          return [k, m]
        }),
      )
  if (areas || physical(base).count) models.original = base
  const result = await build({
    configFile: false,
    publicDir: false,
    build: {
      write: false,
      lib: {
        entry: heat
          ? 'web/thermal-view.ts'
          : areas
            ? 'web/bearing-view.ts'
            : 'web/physical-view.ts',
        name: 'Viewer',
        formats: ['iife'],
      },
    },
  })
  const js = [result].flat()[0].output[0].code.replace(/<\/script/gi, '<\\/script')
  const data = JSON.stringify(models).replaceAll('<', '\\u003c')
  const license = readFileSync('node_modules/three/LICENSE', 'utf8').replaceAll('--', '—')
  writeFileSync(
    out,
    `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Arqon · ${heat ? 'Continuidade térmica' : areas ? 'Áreas de apoio' : 'Sistemas construtivos'}</title><body style="margin:0"><div id="viewer" style="height:100dvh"></div><script>${js}\nViewer.${heat ? 'thermalView' : areas ? 'bearingView' : 'physicalView'}(document.getElementById('viewer'),${data},'${heat ? 'original' : 'lsf'}',${JSON.stringify(heat ? insulation(source) : pads).replaceAll('<', '\\u003c')}${heat ? ',async()=>"' + (await revision(source)) + '",' + JSON.stringify(source).replaceAll('<', '\\u003c') : ''})</script><!--${license}--></html>`,
    { flag: 'wx' },
  )
}
