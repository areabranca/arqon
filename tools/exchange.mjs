import { siteDrawing } from '../dist/sdk/site-drawing.js'
import { boxSections, lightSections, sectionBuilder, assemblySheet, sectionDXF } from '../dist/sdk/sections.js'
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
const cuts=[...report.stormwater.flatMap(n=>n.boxes.flatMap(b=>boxSections(m,n,b))),...report.skylights.flatMap(l=>lightSections(m,l))]
if(cuts.length>256)throw Error('Maximum 256 assembly sheets per export')
const sections=cuts.map((s,i)=>({id:'S'+String(i+1).padStart(3,'0'),...s}))
for (const a of report.findings) {
  const drawing = cut(a)
  if (!drawing?.profiles.length) continue
  if (sections.length >= 256) throw Error('Maximum 256 assembly sheets per export')
  sections.push({ id: 'S' + String(sections.length + 1).padStart(3, '0'), ...drawing })
}
if (!sections.length && !rows.length && !report.catchments.length && !report.siteWalls.length)
  throw Error('No eligible assembly sections or returns')
const ifc = await exportIFC(m)
mkdirSync(out)
const save = (name, data) => writeFileSync(join(out, name), data, { flag: 'wx' })
save('model.ifc', ifc)
if (report.siteWalls.length) {
  const csv = ['id,length_mm,net_mm,gates_mm,posts,wall_m3,footing_m3,post_m3,panel_m3,cap_m3,issues']
  for (const r of report.siteWalls) {
    csv.push([r.spec.id,r.lengthMm,r.netMm,r.gateMm,r.posts,r.wallM3,r.footingM3,r.postM3,r.panelM3,r.capM3,r.issues.join('|')].join(','))
    for (const section of [false,true]) {
      const base = 'Boundary-' + r.spec.id + (section ? '-section' : '-elevation')
      const { svg, dxf } = siteDrawing(r, section)
      save(base + '.svg', svg)
      save(base + '.dxf', dxf)
    }
  }
  save('Fences.csv', csv.join('\n') + '\n')
}
if(report.skylights.length)save('K001.csv',['id,host,plan_m2,surface_m2,removed_m3,glass_m2,drainage_review',...report.skylights.map(l=>[l.spec.id,l.host,l.planM2,l.surfaceM2,l.removedM3,l.glassM2,l.drainage].join(','))].join('\n')+'\n')
for (const [i, n] of report.stormwater.entries()) {
  const name = 'W' + String(i + 1).padStart(3, '0')
  if(n.boxes.length)save(name+'-boxes.csv',['node,type,size_mm,wall_mm,rim_mm,bottom_mm,inverts_mm,outlet_mm,sump_mm,storage_l,basin,area_m2,coefficient',...n.boxes.map(b=>[b.id,b.kind,b.spec.size,b.spec.wall,b.spec.rim,b.spec.bottom,b.ports.filter(q=>!q.out).map(q=>q.other+'='+q.invert).join('|'),b.outlet,b.sump,b.storageL,b.spec.basin,b.spec.areaM2,b.spec.coefficient].join(','))].join('\n')+'\n')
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
    const [a, b, z] = p.start,
      [x, y, h] = p.end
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
  let handle=1024
  for(const b of n.boxes){
    const {size,wall,rim,bottom}=b.spec
    const radius=size/2
    const line=(layer,x,y,u,v,z)=>dxf.push(0,'LINE',5,(handle++).toString(16),100,'AcDbEntity',8,layer+'_'+b.id,100,'AcDbLine',10,x,20,y,30,z,11,u,21,v,31,z)
    for(const z of [rim,bottom]){
      const layer=z===rim?'BOX_RIM':'BOX_BASE'
      for(const sign of [-1,1]){
        line(layer,b.x-radius,b.y+sign*radius,b.x+radius,b.y+sign*radius,z)
        line(layer,b.x+sign*radius,b.y-radius,b.x+sign*radius,b.y+radius,z)
      }
    }
    for(const sx of [-1,1])for(const sy of [-1,1]){
      const x=b.x+sx*radius,y=b.y+sy*radius
      dxf.push(0,'LINE',5,(handle++).toString(16),100,'AcDbEntity',8,'BOX_SIDE_'+b.id,100,'AcDbLine',10,x,20,y,30,bottom,11,x,21,y,31,rim)
    }
    if(b.kind==='gully')for(let k=0;k<9;k++){
      const x=b.x-radius+(2*k+.5)*size/17
      line('GRATE',x,b.y-radius+wall,x,b.y+radius-wall,rim)
    }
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
      frameJunctions: report.frameJunctions,
      masonry: report.masonry,
      rainfall: report.rainfall,
      stormwater: report.stormwater,
      skylights: report.skylights,
      siteWalls: report.siteWalls,
      catchments: report.catchments,
      sections,
      details,
    },
    null,
    2,
  ),
)
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
for(const [i,r] of report.frameJunctions.entries()){
  const lines=['host,element,interface,layer,actual_mm,reference_mm,status']
  for(const f of r.faces)lines.push([r.host,f.member,'face-'+f.side,f.layer,f.actualMm,f.offsetMm,f.review?'review':'within'].join(','))
  for(const p of r.contacts) lines.push([r.host,p.member,'cover',p.layer,p.coverMm,p.nominalMm,p.status].join(','))
  const frames=['host,opening,face,exterior_mm,depth_mm,interior_mm,profile_mm,subframe_mm,seal_mm,perimeter_mm,flashing_mm,projection_mm,drip_mm,shutters_to_review']
  const travel=['host,opening,shutter,box_depth_mm,guide_mm,closed_pct,drop_mm,travel_mm,curtain_width_mm,interrupted_mm,conflicts,slope_pct,stone_fall_mm,drip_fall_mm,end_dam_mm,stone_m3,restored_mm,missing_mm,core_mm,access_depth_mm,rail_mm,lap_mm']
  for(const o of r.openings){
    const p=o.placement,d=p?.drainage
    if(p&&(d||p.shutters.length))for(const s of p.shutters.length?p.shutters:[null]){
      travel.push([r.host,o.id,s?.id,s?.boxDepthMm,p.spec.guideMm??0,s?.closed,s?.dropMm,s?.travelMm,s?.widthMm,s?.insulation.reduce((a,l)=>a+l.cutMm,0),s?.issues.join('|'),d?.slopePct,d?.stoneFallMm,d?.projectedFallMm,d?.endDamMm,d?.stoneVolumeM3,s?.lining?.restoredMm,s?.lining?.missingMm,s?.coreDepthMm,s?.lining?.accessDepthMm,s?.lining?.rail,s?.lining?.lap].join(','))
    }
    if(o.placement){
      const p=o.placement,s=p.spec
      frames.push([r.host,o.id,s.face,p.outerMm,s.depthMm,p.innerMm,p.profileMm,s.subframeMm??0,s.sealMm??0,p.perimeterMm,s.flashingMm??0,s.projectionMm??0,s.dripMm??0,p.shutters.filter(q=>q.review).map(q=>q.id).join('|')].join(','))
    }
    if(o.lintel){
      const l=o.lintel
      for(const [edge,value] of [['start',l.startMm],['end',l.endMm]])
        lines.push([r.host,o.id,'bearing-'+edge,'',value,l.minBearingMm,value>=l.minBearingMm?'within':'short'].join(','))
      lines.push([r.host,o.id,'head-gap','',l.gapMm,l.maxGapMm,l.gapMm<=l.maxGapMm?'within':'gap'].join(','))
    }
    for(const edge of o.edges)lines.push([r.host,o.id,edge.name,'',edge.mm,'',edge.mm?'authored':'missing'].join(','))
  }
  if(travel.length>1)save('B'+String(i+1).padStart(3,'0')+'.csv',[...travel,''].join('\r\n'))
  if(frames.length>1)save('F'+String(i+1).padStart(3,'0')+'.csv',[...frames,''].join('\r\n'))
  save('J'+String(i+1).padStart(3,'0')+'.csv',[...lines,''].join('\r\n'))
}
for (const [i, r] of report.masonry.entries()) {
  save('M'+String(i+1).padStart(3,'0')+'.csv', [
    'host,role,layer,material,kind,mm,equivalent_m2,volume_m3,whole,cut,joints_m3',
    ...r.layers.map(l=>[r.spec.host,r.spec.role,l.index+1,l.material,l.kind,l.mm,l.netM2,l.volumeM3,l.whole,l.cut,l.jointsM3].join(',')), ''
  ].join('\r\n'))
}
for (const [i, r] of report.rainfall.entries()) {
  const name = 'H' + String(i + 1).padStart(3, '0'),
    s = r.spec
  const rows = [
    'from,to,method,internal_mm,slope_pct,effective_m2,demand_l_s,capacity_l_s,ratio,theoretical_mm,status',
  ]
  for (const p of r.pipes)
    rows.push(
      [
        p.from,
        p.to,
        p.method,
        p.internalMm,
        p.slopePercent,
        p.effectiveM2,
        p.demandLs,
        p.capacityLs,
        p.utilization,
        p.requiredBoreMm,
        p.status,
      ].join(','),
    )
  save(name + '.csv', [...rows, ''].join('\r\n'))
  const f = (v, d = 3) => (v == null ? '—' : v.toFixed(d))
  const status = {
    over: 'Excede',
    within: 'Dentro',
    missing: 'Dados em falta',
    inactive: 'Inativo',
    invalid: 'Rever percurso',
  }
  save(
    name + '.html',
    `<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Arqon · ${s.roof}</title>
<style>body{margin:4vw auto;padding:0 20px;max-width:980px;color:#14333b;font:15px/1.5 system-ui}h1{font-size:30px;line-height:1.15}h2{font-size:18px;margin-top:24px}header{color:#087567;font-weight:700;letter-spacing:1px}aside{background:#ebf4f1;padding:12px;border-left:4px solid #097970}section{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}td,th{padding:7px;border-bottom:1px solid #dfe6e6;text-align:right}td:first-child,th:first-child{text-align:left}.over,.invalid{color:#a93512;background:#fff0eb}.missing{background:#fff5da}a{color:#056859}small{overflow-wrap:anywhere}@media print{body{margin:0;font-size:11px}td,th{padding:3px;font-size:10px}h2{break-after:avoid}}</style>
<header>ARQON / ESTUDO PLUVIAL · ${name}</header>
<h1>${escape(s.location)} · ${s.roof}</h1>
<p>${s.region === 'manual' ? 'Entrada manual · ' + escape(s.source) : 'Portugal · região ' + s.region + ' indicada pelo autor, a confirmar'} · T = ${s.years} anos · ${s.minutes} min</p>
<aside><strong>${f(r.mmH, 2)} mm/h · ${f(r.totalLs)} L/s</strong> · Projeção ${f(r.planM2, 2)} m² · Área efetiva ${f(r.effectiveM2, 2)} m² · Sem saída ${f(r.unservedLs)} L/s</aside>
<p>${r.outfalls.map((q) => q.id + ' · ' + f(q.demandLs) + ' L/s').join(' &nbsp; / &nbsp; ')}</p>
<p>${report.stormwater
      .find((q) => q.spec.roof === s.roof)
      .issues.map((q) => q.code + ' · ' + q.at)
      .join(' / ')}</p>
<h2>Verificação por troço</h2>
<section><table><thead><tr><th>Troço</th><th>Método</th><th>Ø int. mm</th><th>i %</th><th>m² efet.</th><th>Q L/s</th><th>Cap. L/s</th><th>Uso</th><th>Ø teór. mm</th><th>Estado</th></tr></thead><tbody>
${r.pipes.map((p) => `<tr class="${p.status}"><td>${p.from} → ${p.to}</td><td>${p.method}</td><td>${p.internalMm ?? '—'}</td><td>${f(p.slopePercent, 2)}</td><td>${f(p.effectiveM2, 2)}</td><td>${f(p.demandLs)}</td><td>${f(p.capacityLs)}</td><td>${p.utilization === null ? '—' : f(p.utilization * 100, 1) + '%'}</td><td>${p.requiredBoreMm ?? '—'}</td><td>${status[p.status]}</td></tr>`).join('')}</tbody></table></section>
<h2>Hipóteses e método</h2>
<p>${r.curve ? 'I = ' + r.curve.a + ' × t^(' + r.curve.b + '), t em minutos. ' : ''}Q = I × Σ(C × A) / 3600. C = 1 por omissão. Alterações por face · ${
      Object.entries(s.coefficients ?? {})
        .map(([k, v]) => k + ' = ' + v)
        .join(', ') || 'nenhuma'
    }.</p>
<p>Coletor circular cheio em regime uniforme · Manning, n = ${s.manning ?? '—'}. Tubo vertical · Wyly–Eaton, kB = ${s.kMm ?? '—'} mm, f = ${s.fill ?? '—'}. O diâmetro teórico é o resultado da inversão da fórmula arredondado para cima.</p>
<p>${r.comparison.map((q) => q.years + ' anos · ' + f(q.mmH, 2) + ' mm/h').join(' / ')}</p>
<p><strong>Estudo preliminar.</strong> ${r.warnings.includes('exploratory') ? 'Cenário exploratório. ' : ''}Confirmar os dados locais, o período de retorno, a carga à entrada, os diâmetros comerciais, acessórios, perdas e condições a jusante. Os resultados não certificam conformidade nem a ativação dos descarregadores.</p>
<p>${r.references.map((url, i) => `<a href="${url}">${['DR 23/95', 'Tabela IDF', 'EPA SWMM', 'HR Wallingford'][i]}</a>`).join(' · ')} · <a href="${name}.csv">CSV</a></p><small>${await revision(source)}</small></html>`,
  )
}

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
    .join('')}${report.rainfall
    .map((r, i) => {
      const stem = 'H' + String(i + 1).padStart(3, '0')
      return `<article><b>${r.spec.roof}</b> · <a href="${stem}.html">Relatório pluvial</a> · <a href="${stem}.csv">CSV</a></article>`
    })
    .join(
      '',
    )}<h2>Conjuntos · A3</h2>${sections.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img loading="lazy" alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}<h2>Retornos de isolamento</h2>${details.map(({ id, target }) => `<article><small>${id} · ${escape(target)}</small><img alt="${id}" src="${id}-1-5.svg"><a href="${id}-1-5.svg">SVG 1:5</a> · <a href="${id}-1-10.svg">SVG 1:10</a> · <a href="${id}.dxf">DXF</a></article>`).join('')}</html>`,
)
