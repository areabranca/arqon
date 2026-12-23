import {wallRuns} from '/web/walls.js'
import * as T from 'three'
import {OrbitControls} from '/node_modules/three/examples/jsm/controls/OrbitControls.js'
import {compile} from '/index.js'
const sample = await (await fetch('/examples/courtyard.arq')).text()
const $=s=>document.querySelector(s)
const input=$('textarea'), canvas=$('canvas'), status=$('output')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
const scene=new T.Scene(), camera=new T.PerspectiveCamera(36,1,.01,1000)
const controls=new OrbitControls(camera,canvas)
controls.maxPolarAngle=Math.PI/2
const light=new T.DirectionalLight(0xfffaf0,2)
light.position.set(-5,9,4)
scene.add(light,new T.HemisphereLight(0xffffff,0xc0cfdd,1.9))
const group=new T.Group()
scene.add(group)
const render=()=>renderer.render(scene,camera)
controls.addEventListener('change',render)
function fit(){
 const bounds=new T.Box3().setFromObject(group)
 if(bounds.isEmpty())return
 const center=bounds.getCenter(new T.Vector3())
 const span=bounds.getSize(new T.Vector3()).length()
 camera.near=span/1000
 camera.far=span*100
 camera.updateProjectionMatrix()
 camera.position.set(6,10,9).normalize().multiplyScalar(span*1.85/Math.min(1,camera.aspect)).add(center)
 controls.target.copy(center)
 controls.update()
 render()
}
new ResizeObserver(()=>{
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 camera.aspect=canvas.clientWidth/canvas.clientHeight
 fit()
}).observe(canvas)
const colors=['#68bfa9','#eda06c','#96afde','#d4bf7c']
let model
function applyCut(){
 const scale=$('#cut').checked ? .25 : 1
 for(const obj of group.children) if(obj.isMesh && !obj.userData.room){
  obj.scale.y=scale
  obj.position.y=model.height*scale/2
 }
 render()
}
$('#cut').onchange=applyCut
function select(room){
 for(const obj of group.children) if(obj.isMesh) obj.material.emissive.setHex(obj.userData.room===room?0x173737:0)
 $('b').textContent=room?room.name+' · '+room.width+' × '+room.depth+' m':model.building+' / '+model.floor
 render()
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
 status.textContent='✓ Compiled · '+model.rooms.length+' rooms · '+Number(total.toFixed(6))+' m²'
 for(const obj of group.children){obj.geometry.dispose();obj.material.dispose()}
 group.clear()
 $('footer').replaceChildren()
  function box(a,b,c,px,py,pz,tint,room){
   const geo=new T.BoxGeometry(a,b,c)
   const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color:tint}))
   obj.position.set(px,py,pz)
   obj.userData.room=room
   if(!room){group.add(obj);return}
   const edges=new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:0x42545b,transparent:true,opacity:.48}))
   edges.position.copy(obj.position)
   group.add(obj,edges)
  }
 const thickness = Math.min(.15,...model.rooms.map(r=>Math.min(r.width,r.depth)/3))
 for(const {alongX,axis,start,end} of wallRuns(model.rooms)){
  const mid=(start+end)/2000, line=axis/1000, len=(end-start)/1000
  const h=model.height, tint='#eeeade'
  if(alongX) box(len+thickness,h,thickness,mid,h/2,-line,tint)
  else box(thickness,h,len-thickness,line,h/2,-mid,tint)
 }
 applyCut()
 model.rooms.forEach((room,i)=>{
  const {x,y,width:w,depth:d}=room, h=model.height, color=colors[i%colors.length]
  box(w,.12,d,x+w/2,-.06,-y-d/2,color,room)
  const btn=document.createElement('button')
  btn.textContent=room.name+' · '+room.area+' m²'
  btn.style.setProperty('--c',color)
  btn.onclick=()=>select(room)
  $('footer').append(btn)
 })
 fit()
 select(null)
}
canvas.onclick=e=>{
 const rect=canvas.getBoundingClientRect()
 const ray=new T.Raycaster()
 ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera)
 select(ray.intersectObjects(group.children).find(h=>h.object.isMesh)?.object.userData.room)
}
$('#fit').onclick=fit
let timer
input.oninput=()=>{clearTimeout(timer);timer=setTimeout(update,160)}
$('#reset').onclick=()=>{input.value=sample;update()}
$('#reset').click()
