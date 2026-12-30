import { sectionBuilder, assemblySheet, sectionDXF } from '../dist/sdk/sections.js'
import { thermal, insulation } from '../dist/sdk/thermal.js'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile, exportIFC, revision } from '../dist/sdk/index.js'
import { exchangeRows, detailSheet, detailDXF, sectionOf } from '../dist/sdk/exchange.js'
const [path, out] = process.argv.slice(2)
if (!path || !out) throw Error('Use node tools/exchange.mjs project.arq NEW_DIRECTORY')
const source = readFileSync(path, 'utf8'),
  result = compile(source)
if (!result.success) throw Error(JSON.stringify(result.diagnostics))
const m = result.model,
  rows = await exchangeRows(m)
const report = thermal(m, insulation(source)),
  cut = sectionBuilder(m, report)
const sections = []
for (const a of report.findings) {
  const drawing = cut(a)
  if (!drawing?.profiles.length) continue
  if (sections.length >= 256) throw Error('Maximum 256 assembly sheets per export')
  sections.push({ id: 'S' + String(sections.length + 1).padStart(3, '0'), ...drawing })
}
if (!sections.length && !rows.length) throw Error('No eligible assembly sections or returns')
const ifc = await exportIFC(m)
mkdirSync(out)
const save = (name, data) => writeFileSync(join(out, name), data, { flag: 'wx' })
save('model.ifc', ifc)
for (const drawing of sections) {
  save(drawing.id + '.dxf', sectionDXF(drawing))
  for (const scale of [5, 10])
    save(drawing.id + '-1-' + scale + '.svg', assemblySheet(drawing, scale))
}
const details = []
for (const target of new Set(rows.map((p) => p.target))) {
  const parts = rows.filter((p) => p.target === target)
  const id = 'D' + String(details.length + 1).padStart(3, '0')
  save(id + '.dxf', detailDXF(parts))
  for (const scale of [5, 10]) save(id + '-1-' + scale + '.svg', detailSheet(parts, scale))
  details.push({ id, target, parts: parts.map((p) => ({ ...p, section: sectionOf(p) })) })
}
save(
  'manifest.json',
  JSON.stringify(
    {
      revision: await revision(source),
      building: m.building,
      units: 'm',
      sectionUnits: 'mm',
      membranes: report.membranes,
      drainage:report.drainage,
      sections,
      details,
    },
    null,
    2,
  ),
)
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
save(
  'index.html',
  `<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Arqon · Pormenores</title><style>body{font:16px system-ui;color:#183f37;background:#edf3f0;margin:4vw auto;max-width:880px;padding:0 12px}a{color:#006858}article{padding:16px;margin:20px auto;background:white;border-radius:12px}img{max-width:100%;display:block;margin:auto}small{overflow-wrap:anywhere}</style><small>ARQON / CONJUNTOS CONSTRUTIVOS</small><h1>${escape(m.building)}</h1><p>${rows.length} peças · ${+rows.reduce((s, p) => s + p.volume, 0).toFixed(9)} m³ · <a href="model.ifc">IFC4</a> · <a href="manifest.json">Manifesto</a></p>Para imprimir à escala, abra o SVG a 100% e confirme a barra de 100 mm. <br>Os perfis DXF usam milímetros à escala real.<h2>Conjuntos · A3</h2>${sections.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img loading="lazy" alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}<h2>Retornos de isolamento</h2>${details.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}</html>`,
)
