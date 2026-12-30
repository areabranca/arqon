import { sectionBuilder, assemblySheet, sectionDXF } from '../dist/sdk/sections.js'
import { thermal, insulation } from '../dist/sdk/thermal.js'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile, exportIFC, revision } from '../dist/sdk/index.js'
import {
  rectangleDXF,
  exchangeRows,
  detailSheet,
  detailDXF,
  sectionOf,
} from '../dist/sdk/exchange.js'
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
if (!sections.length && !rows.length && !report.catchments.length)
  throw Error('No eligible assembly sections or returns')
const ifc = await exportIFC(m)
mkdirSync(out)
const save = (name, data) => writeFileSync(join(out, name), data, { flag: 'wx' })
save('model.ifc', ifc)
for (const [i, n] of report.stormwater.entries()) {
  const name = 'W' + String(i + 1).padStart(3, '0')
  const points = new Map(n.nodes.map((node) => [node.id, node.point]))
  const dxf = [
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1015',
    9,
    '$INSUNITS',
    70,
    4,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'ENTITIES',
  ]
  const rows = ['from,to,kind,diameter_mm,length_m,drop_mm,slope_percent,area_m2,branch']
  for (const [j, p] of n.pipes.entries()) {
    const [a, b, z] = points.get(p.from),
      [x, y, h] = points.get(p.to)
    const branch = p.emergency ? 'overflow' : 'primary'
    dxf.push(
      0,
      'LINE',
      5,
      (256 + j).toString(16),
      100,
      'AcDbEntity',
      8,
      'SW_' + branch.toUpperCase() + '_' + j,
      100,
      'AcDbLine',
      10,
      a,
      20,
      b,
      30,
      z,
      11,
      x,
      21,
      y,
      31,
      h,
    )
    rows.push(
      [p.from, p.to, p.kind, p.mm, p.lengthM, p.dropMm, p.slopePercent, p.areaM2, branch].join(','),
    )
  }
  save(name + '.dxf', [...dxf, 0, 'ENDSEC', 0, 'EOF', ''].join('\r\n'))
  save(name + '.csv', [...rows, ''].join('\r\n'))
}
for (const [i, c] of report.catchments.entries()) {
  const name = 'C' + String(i + 1).padStart(3, '0')
  const parts = c.regions.map((r) => {
    const polygon = r.polygon.map(([x, y]) => [x * 1000, y * 1000])
    return { polygon, layer: 'BASIN_' + r.target.replaceAll('/', '_').toUpperCase() }
  })
  save(name + '.dxf', rectangleDXF(parts))
  const header = 'roof,target,plan_m2,surface_m2,status'
  const lines = c.basins.map((b) =>
    [c.spec.id, b.target, b.planM2, b.surfaceM2, c.issues.includes(b) ? 'review' : 'assigned'].join(
      ',',
    ),
  )
  save(name + '.csv', [header, ...lines, ''].join('\r\n'))
}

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
      drainage: report.drainage,
      stormwater: report.stormwater,
      catchments: report.catchments,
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
  `<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Arqon · Pormenores</title><style>body{font:16px system-ui;color:#183f37;background:#edf3f0;margin:4vw auto;max-width:880px;padding:0 12px}a{color:#006858}article{padding:16px;margin:20px auto;background:white;border-radius:12px}img{max-width:100%;display:block;margin:auto}small{overflow-wrap:anywhere}</style><small>ARQON / CONJUNTOS CONSTRUTIVOS</small><h1>${escape(m.building)}</h1><p>${rows.length} peças · ${+rows.reduce((s, p) => s + p.volume, 0).toFixed(9)} m³ · <a href="model.ifc">IFC4</a> · <a href="manifest.json">Manifesto</a></p>Para imprimir à escala, abra o SVG a 100% e confirme a barra de 100 mm. <br>Os perfis DXF usam milímetros à escala real.${report.catchments
    .map((c, i) => {
      const stem = 'C' + String(i + 1).padStart(3, '0')
      return `<article><b>${escape(c.spec.id)}</b> · ${c.planM2} m² · Sem ralo ${c.unassignedM2} m² · <a href="${stem}.dxf">Bacias DXF</a> · <a href="${stem}.csv">Áreas CSV</a></article>`
    })
    .join('')}${report.stormwater
    .map((n, i) => {
      const stem = 'W' + String(i + 1).padStart(3, '0')
      return `<article><b>${escape(n.spec.roof)}</b> · Principal ${n.primaryM2} m² · Emergência ${n.overflowM2} m² · Sem saída ${n.unservedM2} m² · <a href="${stem}.dxf">Rede 3D DXF</a> · <a href="${stem}.csv">Tubos CSV</a></article>`
    })
    .join(
      '',
    )}<h2>Conjuntos · A3</h2>${sections.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img loading="lazy" alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}<h2>Retornos de isolamento</h2>${details.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}</html>`,
)
