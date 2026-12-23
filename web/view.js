import * as T from 'three'
import {OrbitControls} from '/node_modules/three/examples/jsm/controls/OrbitControls.js'
import {compile} from '/index.js'
const sample = await (await fetch('/examples/quinta.arq')).text()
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
function select(item){
 for(const obj of group.children) obj.material.emissive.setHex(item && obj.userData.item===item?0x22584c:0)
 const fmt=n=>+n.toFixed(3)
 $('#info').textContent=!item?'':item.steps?item.id+' · '+item.steps+' steps · '+item.rise+' m rise':item.name?
   item.name+' · '+item.area+' m² · '+fmt(item.perimeter)+' m perimeter':
   item.sides?item.id+' · '+(item.sides.join(' ↔ ')||'Independent')+' · '+fmt(item.end-item.start)+' m × '+fmt(item.thickness*1000)+' mm':
   item.kind+' '+item.id+' · '+item.width+' × '+item.height+' m · sill '+item.sill+' m'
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
 for(const s of w.solids)part(s.start,s.end,s.bottom,s.top,ink)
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
function slab(room,floor,color){
 const s=floor.stair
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
   slab(room,floor,color)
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
   btn.style.setProperty('--c',color)
   btn.onclick=()=>select(room)
   $('footer').append(btn)
  })
  const stair=model.floors[index+1]?.stair
  if(stair)flight(stair)
  if(plan && floor.stair)flight(floor.stair,-floor.stair.rise)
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
 let result
 try{result=compile(input.value)}catch(e){status.textContent=e.message;return}
 status.style.color=result.success?'#9aeac7':'#ffc69e'
 if(!result.success){
  const d=result.diagnostics[0]
  status.textContent=d.code+' · Line '+d.line+' · '+d.message+' · Showing last valid model'
  return
 }
 model=result.model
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
