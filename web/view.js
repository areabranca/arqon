import * as T from 'three'
import {OrbitControls} from '/node_modules/three/examples/jsm/controls/OrbitControls.js'
import {compile} from '/index.js'
const sample = await (await fetch('/examples/materials.arq')).text()
const $=s=>document.querySelector(s)
const input=$('textarea'), canvas=$('canvas'), status=$('output')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,1000)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=Math.PI/2
const light=new T.DirectionalLight(0xfffaf0,2.1)
light.position.set(-5,9,4)
scene.add(light,new T.HemisphereLight(0xffffff,0xc0cfdd,1.8))
const group=new T.Group()
scene.add(group)
const labels=document.createElement('div')
canvas.after(labels)
function render(){
 renderer.render(scene,camera)
 for(const label of labels.children){
  const v=label.point.clone().project(camera)
  label.style.left=(v.x+1)*50+'%'
  label.style.top=(1-v.y)*50+'%'
  label.hidden=label.span*canvas.clientWidth*camera.zoom/(camera.right-camera.left)<85
 }
}
controls.addEventListener('change',render)
let model,plan=false
const colors=['#d8b588','#a0c4bb','#abc2d7','#dac7af']
function fit(){
 const bounds=new T.Box3().setFromObject(group)
 if(bounds.isEmpty())return
 const center=bounds.getCenter(new T.Vector3())
 const span=bounds.getSize(new T.Vector3()).length()
 const aspect=canvas.clientWidth/canvas.clientHeight
 const half=span*(plan ? .49 : .63)/Math.min(1,aspect)
 Object.assign(camera,{top:half,bottom:-half,left:-half*aspect,right:half*aspect,zoom:1,near:span/1000,far:span*10})
 camera.updateProjectionMatrix()
 camera.position.set(...(plan?[0,1,.000001]:[-6,10,12])).normalize().multiplyScalar(span*2).add(center)
 controls.target.copy(center)
 controls.enableRotate=!plan
 controls.update()
 render()
}
new ResizeObserver(()=>{
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 fit()
}).observe(canvas)
const textures=new Map()
function paint(mesh,id){
 if(!mesh||!id)return
 const spec=materials.get(id)
 const mat=mesh.material
 mat.color.set(spec.color)
 mat.roughness=spec.roughness
 mat.metalness=spec.metalness
 if(spec.texture==='plain')return
 if(!textures.has(spec.texture)){
  const tile=document.createElement('canvas')
  tile.width=tile.height=256
  const ctx=tile.getContext('2d')
  let seed=73
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  ctx.fillStyle='#fafafa'
  ctx.fillRect(0,0,256,256)
  if(spec.texture==='wood'){
   for(let y=0;y<256;y+=32){
    ctx.fillStyle='rgba(50,27,6,'+(.03+random()*.18)+')'
    ctx.fillRect(0,y,256,32)
    ctx.fillStyle='#958879'
    ctx.fillRect(0,y,256,1)
    ctx.fillRect(Math.floor(random()*256),y,1,32)
    for(let i=0;i<38;i++){
     ctx.fillStyle='rgba(78,56,30,0.07)'
     ctx.fillRect(random()*256,y+random()*31,random()*124,.8)
    }
   }
  }else{
   for(let i=0;i<24000;i++){
    ctx.fillStyle='rgba(60,55,48,'+random()*.24+')'
    ctx.fillRect(random()*256,random()*256,1.8,1.8)
   }
   if(spec.texture==='tile'){
    ctx.fillStyle='#aaa69e'
    for(let i=0;i<256;i+=128){
     ctx.fillRect(i,0,2,256)
     ctx.fillRect(0,i,256,2)
    }
   }
  }
  const map=new T.CanvasTexture(tile)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.repeat.set(.6,.6)
  textures.set(spec.texture,map)
 }
 mat.map=textures.get(spec.texture)
 mat.bumpMap=mat.map
 mat.bumpScale=.002
}
const euro=new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'})
const fmt=n=>n===null?'—':Number(n.toFixed(3)).toLocaleString('en-IE')
let materials,assemblies
const report=$('#report')
function rowsForScope(){
 const scope=$('#scope').value
 return model.quantities.filter(r=>scope==='*'||scope===r.floor)
}
function reportData(){
 const rows=rowsForScope()
 const groups=new Map()
 let subtotal=0,unpriced=0
 for(const row of rows){
  const key=row.material+'/'+row.kind
  if(!groups.has(key))groups.set(key,{...row,area:0,volume:0,mass:0,cost:0})
  const g=groups.get(key)
  for(const field of ['area','volume','mass','cost'])g[field]=row[field]===null?null:g[field]+row[field]
  if(row.cost===null)unpriced++
  else subtotal+=row.cost
 }
 const body=$('#items')
 body.replaceChildren()
 for(const g of groups.values()){
  const m=materials.get(g.material)
  const tr=document.createElement('tr')
  const values=[g.material,g.kind,fmt(g.area),fmt(g.volume),fmt(g.mass),m.price===null?'—':euro.format(m.price)+'/'+(m.unit==='m2'?'m²':'m³'),g.cost===null?'Unpriced':euro.format(g.cost)]
  for(const value of values){
   const td=document.createElement('td')
   td.textContent=value
   tr.append(td)
  }
  tr.firstChild.style.borderLeft='6px solid '+m.color
  body.append(tr)
 }
 $('#sum').textContent=rows.length?euro.format(subtotal):'No assignments'
 const floors=model.floors.filter(f=>$('#scope').value==='*'||f.name===$('#scope').value)
 const bare=floors.flatMap(f=>f.walls).filter(w=>!w.assembly).length
 const finishes=floors.flatMap(f=>f.rooms).filter(r=>r.kind==='room').reduce((n,r)=>n+Number(!r.finish)+Number(!r.ceiling),0)
 $('#coverage').textContent=rows.length+' entries · '+unpriced+' unpriced · '+bare+' unassigned walls · '+finishes+' unassigned room finishes'
 $('#csv').disabled=!rows.length
}
$('#scope').onchange=reportData
$('#takeoff').onclick=()=>{
 $('#scope').replaceChildren(new Option('Whole building','*'),...model.floors.map(f=>new Option(f.name,f.name)))
 $('#scope').value=$('#level').value
 reportData()
 report.showModal()
}
$('#csv').onclick=()=>{
 const lines=['Floor,Source,Kind,Material,Area_m2,Volume_m3,Mass_kg,Rate_EUR,Unit,Cost_EUR']
 for(const r of rowsForScope()){
  const m=materials.get(r.material)
  lines.push([r.floor,r.source,r.kind,r.material,r.area,r.volume,r.mass,m.price,m.unit,r.cost]
   .map(x=>typeof x==='number'?Number(x.toFixed(8)):x).join(','))
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}))
 a.download=model.building+'-materials.csv'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function select(item){
 for(const obj of group.children) obj.material.emissive.setHex(item && obj.userData.item===item?0x22584c:0)
 const fmt=n=>+n.toFixed(3)
 $('#info').textContent=!item?'':item.steps?item.id+' · '+item.steps+' steps · '+item.rise+' m rise':item.name?
   item.name+' · '+item.area+' m² · '+fmt(item.perimeter)+' m perimeter':
   item.sides?item.id+' · '+(item.sides.join(' ↔ ')||'Independent')+' · '+fmt(item.end-item.start)+' m × '+fmt(item.thickness*1000)+' mm':
   item.kind+' '+item.id+' · '+item.width+' × '+item.height+' m · sill '+item.sill+' m'
 if(item?.assembly){
  $('#info').textContent+=' · '+item.assembly+' · '+fmt(item.netArea)+' m² net'
  const bar=document.createElement('div')
  bar.className='layers'
  const legend=[]
  for(const layer of assemblies.get(item.assembly).layers){
   const band=document.createElement('div')
   band.style.flex=String(layer.thickness)
   band.style.background=materials.get(layer.material).color
   bar.append(band)
   legend.push(layer.material+' '+fmt(layer.thickness*1000)+' mm')
  }
  $('#info').append(bar,legend.join(' / '))
 }
 if(item?.name)$('#info').textContent+=' · Floor '+(item.finish||'—')+' · Ceiling '+(item.ceiling||'—')
 render()
}
function box(w,h,d,x,y,z,color,item,glass=false){
 if(Math.min(w,h,d)<=1e-8)return
 const obj=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,transparent:glass,opacity:glass ? .52 : 1}))
 obj.position.set(x,y,z)
 obj.userData.item=item
 group.add(obj)
 return obj
}
function drawWall(w,floor){
 const limit=plan?Math.min(1.2,floor.height*.7):$('#cut').checked?floor.height*.4:floor.height
 const [x,y]=w.from
 const angle=Math.atan2(w.to[1]-y,w.to[0]-x)
 const dx=Math.cos(angle),dy=Math.sin(angle)
 const ink=plan?0x253941:0xf6f1e7
 const frame=0x344c51
 function part(a,b,base,top,color,item=w,depth=w.thickness,glass=false){
  const high=Math.min(top,limit)
  if(base>=high || (plan && top<limit))return
  const p=(a+b)/2, y=(base+high)/2
  const u=p-w.start
  const mesh=box(b-a,high-base,depth,w.from[0]+u*dx,y,-w.from[1]-u*dy,color,item,glass)
  if(mesh)mesh.rotation.y=angle
  return mesh
 }
 // Round end caps close arbitrary-angle joins without projecting square corners.
 if(!plan || w.height>=limit){
  const high=Math.min(limit,w.height)
  for(const [a,b] of [w.from,w.to]){
   const cap=new T.Mesh(new T.CylinderGeometry(w.thickness/2,w.thickness/2,high,24),new T.MeshStandardMaterial({color:ink}))
   cap.position.set(a,high/2,-b)
   cap.userData.item=w
   group.add(cap)
  }
 }
 const layers=assemblies.get(w.assembly)?.layers
 for(const s of w.solids){
  if(!layers){part(s.start,s.end,s.bottom,s.top,ink);continue}
  let offset=-w.thickness/2
  for(const layer of layers){
   const mesh=part(s.start,s.end,s.bottom,s.top,ink,w,layer.thickness)
   if(mesh){
    mesh.translateZ(offset+layer.thickness/2)
    paint(mesh,layer.material)
   }
   offset+=layer.thickness
  }
 }
 for(const o of w.openings){
  const a=w.start+o.offset,b=a+o.width,lo=o.sill,hi=lo+o.height
  const f=Math.min(.055,o.width/5,o.height/5)
  const depth=w.thickness*.85
  part(a,a+f,lo,hi,frame,o,depth)
  part(b-f,b,lo,hi,frame,o,depth)
  part(a+f,b-f,hi-f,hi,frame,o,depth)
  if(o.kind==='window'){
   part(a+f,b-f,lo,lo+f,frame,o,depth)
   part((a+b-f)/2,(a+b+f)/2,lo+f,hi-f,frame,o,depth)
   part(a+f,b-f,lo+f,hi-f,0x68bbcf,o,depth*.23,!plan)
  }
 }
}
function slab(room,floor,color,ceilingView,above){
 const s=ceilingView?above?.stair:floor.stair
 const {x,y,width:w,depth:d}=room
 if(!s || room.name!==s.room){
  const shape=new T.Shape(room.boundary.map(([a,b])=>new T.Vector2(a,b)))
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:floor.slab,bevelEnabled:false}),new T.MeshStandardMaterial({color,roughness:room.kind==='pool' ? .18 : .87}))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=-floor.slab-(room.kind==='pool' ? .06:0)
  mesh.userData.item=room
  group.add(mesh)
  return
 }
 const patch=(a,b,c,e)=>box(c-a,floor.slab,e-b,(a+c)/2,-floor.slab/2,-(b+e)/2,color,room)

 patch(x,y,s.x,y+d)
 patch(s.x+s.width,y,x+w,y+d)
 patch(s.x,y,s.x+s.width,s.y)
 patch(s.x,s.y+s.depth,s.x+s.width,y+d)
}
function flight(s,offset=0){
 const run=s.depth/s.steps, rise=s.rise/s.steps
 for(let i=0;i<s.steps;i++){
  box(s.width,rise,run,s.x+s.width/2,offset+(i+.5)*rise,-s.y-(i+.5)*run,i%2?0xb67c53:0xd19a6c,s)
 }
}
// Place a label inside a concave shape even if its area centroid falls outside.
function labelPoint(room){
 const [cx,cy]=room.centroid
 const p=room.boundary
 let best=0,point=[cx,cy]
 for(const y of [cy,...p.map((a,i)=>(a[1]+p[(i+1)%p.length][1])/2)]){
  const cuts=[]
  p.forEach(([ax,ay],i)=>{
   const [bx,by]=p[(i+1)%p.length]
   if((ay>y)!==(by>y))cuts.push(ax+(y-ay)*(bx-ax)/(by-ay))
  })
  cuts.sort((a,b)=>a-b)
  for(let i=1;i<cuts.length;i+=2){
   const a=cuts[i-1],b=cuts[i]
   if(y===cy && cx>a && cx<b)return [cx,cy]
   if(b-a>best){best=b-a;point=[(a+b)/2,y]}
  }
 }
 return point
}
function draw(){
 for(const obj of group.children){obj.geometry.dispose();obj.material.dispose()}
 group.clear()
 labels.replaceChildren()
 $('footer').replaceChildren()
 const all=!plan && $('#level').value==='*'
 $('#site').hidden=!all||!model.floors.some(f=>f.elevation<0)||!model.floors.some(f=>f.elevation>=0)
 const focus=Math.max(0,model.floors.findIndex(f=>f.name===$('#level').value))
 $('#site').disabled=$('#explode').ariaPressed==='true'
 $('#explode').disabled=$('#ghost').disabled=!all||model.floors.length===1
 const spread=all && $('#explode').ariaPressed==='true'
 const ghost=all && $('#ghost').ariaPressed==='true'
 let area=0,count=0
 model.floors.forEach((floor,index)=>{
  if(!all && index!==focus)return
  if(!$('#site').hidden && $('#site').ariaPressed==='true' && floor.elevation<0 && !spread)return
  const base=floor.elevation+(spread?index*4:0)
  const first=group.children.length
  for(const w of floor.walls)drawWall(w,floor)
  floor.rooms.forEach((room,i)=>{
   const {x,y,width:w,depth:d}=room, color=room.kind==='pool'?'#52bed3':room.kind==='terrace'?'#e1d6be':colors[i%colors.length]
   if(room.kind==='room'){area+=room.area;count++}
   const begin=group.children.length
   slab(room,floor,color,$("#ceiling").checked,model.floors[index+1])
   const finish=$('#ceiling').checked?room.ceiling:room.finish
   for(const mesh of group.children.slice(begin)){
    if(finish)paint(mesh,finish)
    else if($('#ceiling').checked)mesh.material.color.set('#ccd1d0')
   }
   if(plan){
    const label=document.createElement('div')
    label.className='tag'
    label.point=new T.Vector3(x+w/2,base,-y-(floor.stair?.room===room || model.floors[index+1]?.stair?.room===room ? d*.12 : d/2))
    if(room.boundary.length!==4 || room.kind==='terrace'){const [px,py]=labelPoint(room);label.point.set(px,base,-py)}
   label.span=w
    label.textContent=room.name+' · '+room.area+' m²'
    labels.append(label)
   }
   if(all && model.floors.length>1)return
   const btn=document.createElement('button')
   btn.textContent=room.name+' · '+room.area+' m²'
   btn.style.setProperty('--c',materials.get(finish)?.color||color)
   btn.onclick=()=>select(room)
   $('footer').append(btn)
  })
  const stair=model.floors[index+1]?.stair
  if(stair && !$("#ceiling").checked)flight(stair)
  if(plan && !$("#ceiling").checked && floor.stair)flight(floor.stair,-floor.stair.rise)
  for(const obj of group.children.slice(first)){
   obj.position.y+=base
   obj.userData.level=floor.name
   if(ghost && index>0){
    obj.material.transparent=true
    obj.material.opacity=.19
    obj.material.depthWrite=false
   }
  }
  if(all && model.floors.length>1){
   const btn=document.createElement('button')
   btn.style.setProperty('--c',colors[index%colors.length])
   btn.textContent=floor.name+' · '+floor.elevation+' m'
   btn.onclick=()=>{$('#level').value=floor.name;draw();fit()}
   $('footer').append(btn)
  }
 })
 $('b').textContent=model.building+' / '+(all?model.floors.length+' levels':model.floors[focus].name)
 if(valid)status.textContent='✓ '+count+' rooms · '+Number(area.toFixed(6))+' m² combined'
 select(null)
}
$('#site').onclick=()=>{
 $('#site').ariaPressed=String($('#site').ariaPressed!=='true')
 $('#explode').ariaPressed='false'
 draw();fit()
}
$('#level').onchange=()=>{draw();fit()}
for(const id of ['#explode','#ghost']){
 const el=$(id)
 el.ariaPressed='false'
 el.onclick=()=>{el.ariaPressed=String(el.ariaPressed!=='true');draw();if(id==='#explode')fit()}
}
let valid=false
function update(){
 valid=false
 $('#takeoff').disabled=true
 let result
 try{result=compile(input.value)}catch(e){status.textContent=e.message;return}
 status.style.color=result.success?'#9aeac7':'#ffc69e'
 if(!result.success){
  const d=result.diagnostics[0]
  status.textContent=d.code+' · Line '+d.line+' · '+d.message+' · Showing last valid model'
  return
 }
 model=result.model
 materials=new Map(model.materials.map(m=>[m.id,m]))
 assemblies=new Map(model.assemblies.map(a=>[a.id,a]))
 $('#takeoff').disabled=false
 valid=true
 const level=$('#level')
 const was=level.value
 level.replaceChildren(new Option('All floors','*'),...model.floors.map(f=>new Option(f.name,f.name)))
 level.value=model.floors.some(f=>f.name===was)?was:plan?model.floors[0].name:'*'
 level.options[0].disabled=plan
 draw()
 fit()
}
let start
canvas.onpointerdown=e=>{start=[e.clientX,e.clientY]}
canvas.onclick=e=>{
 if(start && Math.hypot(e.clientX-start[0],e.clientY-start[1])>4)return
 const rect=canvas.getBoundingClientRect()
 const ray=new T.Raycaster()
 ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
 select(ray.intersectObjects(group.children)[0]?.object.userData.item)
}
$('#fit').onclick=fit
$('#cut').onchange=draw
$('#ceiling').onchange=draw
$('#plan').onclick=()=>{
 plan=!plan
 const level=$('#level')
 level.options[0].disabled=plan
 if(plan && level.value==='*')level.selectedIndex=Math.max(1,1+model.floors.findIndex(f=>f.elevation===0))
 $('#plan').textContent=plan?'3D view':'Floor plan'
 $('#cut').disabled=plan
 draw()
 fit()
}
$('#save').onclick=()=>{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([input.value],{type:'text/plain'}))
 link.download=model.building+'.arq'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
$('#open').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 if(file.size>65536){status.textContent='Maximum file size is 64 KiB';return}
 input.value=await file.text()
 update()
}
let timer
input.oninput=()=>{clearTimeout(timer);timer=setTimeout(update,160)}
$('#reset').onclick=()=>{input.value=sample;update()}
$('#reset').click()
