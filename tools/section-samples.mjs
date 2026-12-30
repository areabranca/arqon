// Fixed comparison fixture. All alternatives stay separate from the authored IFC.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '../dist/sdk/index.js'
import { facade } from '../dist/sdk/facade.js'
import { thermal, insulation } from '../dist/sdk/thermal.js'
import { sectionBuilder, sectionDXF, assemblySheet } from '../dist/sdk/sections.js'

const folder = process.argv[2]
if (!folder) throw Error('Use node tools/section-samples.mjs NEW_DIRECTORY')
mkdirSync(folder)
const write = (name, body) => writeFileSync(join(folder, name), body, { flag: 'wx' })
const src = readFileSync('examples/returns.arq', 'utf8')
const variants = ['masonry', 'lsf', 'icf', 'membrane']
for (const name of variants) {
  const text =
    name === 'membrane'
      ? src
          .replace('material Lime', 'material EPDM { color "#112233" }\n  material Lime')
          .replace('Lime 15 mm Cork', 'Lime 13 mm EPDM 2 mm Cork')
      : facade(src, name)
  const result = compile(text)
  if (!result.success) throw Error(JSON.stringify(result.diagnostics))
  const m = result.model,
    report = thermal(m, insulation(text))
  const section = sectionBuilder(
    m,
    report,
  )(report.findings.find((a) => a.id === 'Ground/Front/Garden/jamb-start'))
  write(name + '.arq', text)
  write(name + '.dxf', sectionDXF(section))
  for (const scale of [5, 10]) write(name + '-1-' + scale + '.svg', assemblySheet(section, scale))
}
