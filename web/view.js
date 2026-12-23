import * as T from 'three'
import {OrbitControls} from '/node_modules/three/examples/jsm/controls/OrbitControls.js'
import {compile} from '/index.js'
const sample = await (await fetch('/examples/courtyard.arq')).text()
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
 const half=span*(plan ? .48 : .62)/Math.min(1,aspect)
 Object.assign(camera,{top:half,bottom:-half,left:-half*aspect,right:half*aspect,zoom:1,near:span/1000,far:span*10})
 camera.updateProjectionMatrix()
 camera.position.set(...(plan?[0,1,.000001]:[6,11,9])).normalize().multiplyScalar(span*2).add(center)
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
 $('#info').textContent=!item?'':item.name?
   item.name+' · '+item.width+' × '+item.depth+' m · '+item.area+' m²':
   item.sides?item.id+' · '+item.sides.join(' ↔ ')+' · '+fmt(item.end-item.start)+' m × '+fmt(item.thickness*1000)+' mm':
   item.kind+' '+item.id+' · '+item.width+' × '+item.height+' m · sill '+item.sill+' m'
 render()
}
function box(w,h,d,x,y,z,color,item,glass=false){
 if(Math.min(w,h,d)<=1e-8)return
 const obj=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,transparent:glass,opacity:glass ? .52 : 1}))
 obj.position.set(x,y,z)
 obj.userData.item=item
 group.add(obj)
}
function drawWall(w){
 const limit=plan?Math.min(1.2,model.height*.7):$('#cut').checked?model.height*.4:model.height
 const ink=plan?0x253941:0xf6f1e7
 const frame=0x344c51
 function part(a,b,base,top,color,item=w,depth=w.thickness,glass=false){
  const high=Math.min(top,limit)
  if(base>=high || (plan && top<limit))return
  const p=(a+b)/2, y=(base+high)/2
  if(w.alongX)box(b-a,high-base,depth,p,y,-w.axis,color,item,glass)
  else box(depth,high-base,b-a,w.axis,y,-p,color,item,glass)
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
function draw(){
 for(const obj of group.children){obj.geometry.dispose();obj.material.dispose()}
 group.clear()
 labels.replaceChildren()
 $('footer').replaceChildren()
 for(const w of model.walls)drawWall(w)
 model.rooms.forEach((room,i)=>{
  const {x,y,width:w,depth:d}=room, color=colors[i%colors.length]
  box(w,.12,d,x+w/2,-.06,-y-d/2,color,room)
  if(plan){
   const label=document.createElement('div')
   label.className='tag'
   label.point=new T.Vector3(x+w/2,0,-y-d/2)
   label.span=Math.min(w,d)
   label.textContent=room.name+' · '+room.area+' m²'
   labels.append(label)
  }
  const btn=document.createElement('button')
  btn.textContent=room.name+' · '+room.area+' m²'
  btn.style.setProperty('--c',color)
  btn.onclick=()=>select(room)
  $('footer').append(btn)
 })
 select(null)
}
function update(){
 let result
 try{result=compile(input.value)}catch(e){status.textContent=e.message;return}
 status.style.color=result.success?'#9aeac7':'#ffc69e'
 if(!result.success){
  const d=result.diagnostics[0]
  status.textContent=d.code+' · Line '+d.line+' · '+d.message+' · Showing last valid model'
  return
 }
 model=result.model
 const total=model.rooms.reduce((n,r)=>n+r.area,0)
 status.textContent='✓ '+model.rooms.length+' rooms · '+model.walls.length+' walls · '+model.walls.flatMap(w=>w.openings).length+' openings · '+Number(total.toFixed(6))+' m²'
 $('b').textContent=model.building+' / '+model.floor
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
