import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const [dir, file] = process.argv.slice(2)
if (!dir || !file) throw Error('Use node tools/section-gallery.mjs EXCHANGE NEW_HTML')
const read = (name) => readFileSync(join(dir, name))
const rows = []
function entry(stem, name) {
  const link = (ext, mime) => 'data:' + mime + ';base64,' + read(stem + ext).toString('base64')
  rows.push({
    name,
    stem: stem.split('/').pop(),
    5: link('-1-5.svg', 'image/svg+xml'),
    10: link('-1-10.svg', 'image/svg+xml'),
    cad: link('.dxf', 'application/dxf'),
  })
}
for (const [id, title] of Object.entries({
  masonry: 'Alvenaria',
  lsf: 'LSF',
  icf: 'ICF',
  membrane: 'Membrana EPDM',
}))
  if (existsSync(join(dir, 'comparacao', id + '.dxf')))
    entry('comparacao/' + id, 'Estudo · ' + title)
for (const [i, s] of JSON.parse(read('manifest.json')).sections.entries()) {
  const id = 'S' + String(i + 1).padStart(3, '0')
  entry(id, id + ' · ' + s.target)
}
if (!rows.length) throw Error('No sheets')
writeFileSync(
  file,
  `<!doctype html><html lang="pt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Arqon · Cortes</title>
<style>body{margin:0;background:#e8eeed;color:#153a34;font:15px system-ui}header{background:#123a34;color:white;padding:16px 3%;display:flex;align-items:center;gap:12px;flex-wrap:wrap}strong{font-size:19px;margin-right:auto}select,a,button{box-sizing:border-box;font:inherit;color:#123a34;background:white;border-radius:6px;border:0;text-decoration:none;padding:9px;max-width:100%;cursor:pointer}a{background:#b4edda}main{margin:16px auto;width:min(95vw,1100px)}img{display:block;width:100%;box-shadow:0 3px 14px #002a1b10}small{display:block;margin:14px 0}@page{size:A3 landscape;margin:0}@media print{header,small{display:none}main,img{margin:0;width:420mm;height:297mm}}</style>
<header><strong>Arqon / Cortes A3</strong><button id="prev" aria-label="Anterior">←</button><select id="sheet" aria-label="Folha"></select><button id="next" aria-label="Seguinte">→</button><select id="scale" aria-label="Escala"><option value="5">1:5</option><option value="10">1:10</option></select><a id="svg">SVG</a><a id="cad">DXF</a></header><main><small id="status"></small><img alt="Pormenor construtivo" id="drawing"><small>Imprimir em A3 horizontal a 100%. A barra de 100 mm mede 20 mm à escala 1:5 e 10 mm à escala 1:10. Os DXF usam coordenadas locais em milímetros.</small></main>
<script>const rows=${JSON.stringify(rows).replaceAll('<', '\\u003c')},get=id=>document.getElementById(id),s=get('sheet'),scale=get('scale')
rows.forEach((q,i)=>s.add(new Option(q.name,i)))
function show(){const q=rows[s.selectedIndex],v=scale.value;get('drawing').src=get('svg').href=q[v];get('svg').download=q.stem+'-1-'+v+'.svg';get('cad').href=q.cad;get('cad').download=q.stem+'.dxf';get('status').textContent=(s.selectedIndex+1)+' / '+rows.length+'   ·   '+(q.name.startsWith('Estudo')?'Variante da ombreira para comparação. Excluída do IFC de referência.':'Corte do modelo de referência. Verificar os encaixes em projeto.')}
for(const [id,n] of [['prev',-1],['next',1]])get(id).onclick=()=>{s.selectedIndex=(s.selectedIndex+n+rows.length)%rows.length;show()}
s.onchange=scale.onchange=show;show()</script></html>`,
  { flag: 'wx' },
)
