const T=THREE, scene=new T.Scene(), camera=new T.PerspectiveCamera(47,innerWidth/innerHeight,.025,70)
const renderer=new T.WebGLRenderer({antialias:true})
document.body.append(renderer.domElement)
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
function resize(){
 renderer.setSize(innerWidth,innerHeight)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
onresize=resize;resize()
scene.background=new T.Color(0xb8c48e)
scene.fog=new T.FogExp2(0xa9ad87,.066)
scene.add(new T.HemisphereLight(0xe8f4ff,0x836551,1.32))
const sun=new T.DirectionalLight(0xffdeb1,3.3)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:30})
sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.008
scene.add(sun,sun.target)
const rim=new T.DirectionalLight(0xb3deff,1.15);rim.position.set(-3,2,-4);scene.add(rim)
let seed=43
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const mat=(color,roughness=.62,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
const sphere=new T.SphereGeometry(1,32,22)
function mesh(g,m,parent=scene){
 const o=new T.Mesh(g,m);parent.add(o);o.castShadow=o.receiveShadow=true;return o
}
function oval(parent,m,x,y,z,a,b,c){
 const o=mesh(sphere,m,parent);o.position.set(x,y,z);o.scale.set(a,b,c);return o
}
const habitat = document.getElementById('habitat')
const beetleChoice = document.getElementById('beetle')
const surfaces = {sand:Sand, bark:Bark}
const meshes = {}
let surface, walker
const cream=mat(0xfff7cc)
const trail=[[0,-3],[-2,-6],[1,-9],[5,-8],[7,-4]]
const {body:beetle, feelers, limbs} = createStag(T)
scene.add(beetle)
let unicorn
function changeBeetle() {
 const useUnicorn = beetleChoice.value === 'unicorn'
 if (useUnicorn && !unicorn) {
  unicorn = createUnicorn(T, unicornModel)
  scene.add(unicorn)
 }
 beetle.visible = !useUnicorn
 if (unicorn) unicorn.visible = useUnicorn
 if (walker) walker = new Walker(walker.yaw, surface.ground, beetleChoice.value, walker.p)
 // Local Y follows the joint axis. Match the oval profile in Blender.
 const slim = useUnicorn ? .8 : 1
 for (const {thigh, shin, toes} of limbs) {
  shin.scale.x = useUnicorn ? 1.18 : 1
  shin.scale.z = useUnicorn ? .65 : 1
  thigh.scale.x = shin.scale.x * slim
  thigh.scale.z = shin.scale.z * slim
  toes.scale.x = toes.scale.z = slim
 }
 document.getElementById('beetle-name').textContent = beetleChoice.selectedOptions[0].textContent
}
beetleChoice.onchange = () => { changeBeetle(); beetleChoice.blur() }
beetleChoice.onpointerdown = e => e.stopPropagation()
changeBeetle()
let count=0,debug=false,slow=false,time=0
const cyan=new T.MeshBasicMaterial({color:0x46fff6}),amber=new T.MeshBasicMaterial({color:0xff9c21})
for (const part of limbs) {
  scene.add(part.thigh, part.shin, part.toes, part.foot)
  part.target = oval(scene,cyan,0,0,0,.045,.045,.045)
}
const drops=trail.map(([x,z])=>{
 const g=new T.Group();scene.add(g);g.position.set(x,0,z)
 oval(g,new T.MeshPhysicalMaterial({color:0x82edfd,transparent:true,opacity:.75,roughness:.1,clearcoat:1}),0,0,0,.22,.24,.22)
 oval(g,cream,-.065,.13,.144,.048,.048,.048)
 const ring=mesh(new T.TorusGeometry(.31,.009,8,40),cyan,g);ring.rotation.x=Math.PI/2
 return g
})
const dustGeo=new T.BufferGeometry()
dustGeo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:2700},(_,i)=>i%3===1?rand()*6:rand()*32-16),3))
const dust=new T.Points(dustGeo,new T.PointsMaterial({size:.025,color:0xffefab}));scene.add(dust)
const keys=new Set()
let sprintTicks = 0
let cameraYaw=0,pitch=.65,zoom=3.95,drag=false
function resetTrail() {
 sprintTicks = 0
 walker = new Walker(0,surface.ground,beetleChoice.value)
 count = 0
 for (const drop of drops) {
  drop.visible = true
  drop.position.y = surface.ground(drop.position.x,drop.position.z)+.23
 }
 cameraYaw=0
 pitch=surface===Sand ? .48 : .65
 zoom=3.95
}
function changeHabitat() {
 const name = habitat.value
 if (surface) scene.remove(meshes[surface===Sand ? 'sand' : 'bark'])
 surface = surfaces[name]
 meshes[name] ??= surface.createMesh(T)
 scene.add(meshes[name])
 const sandy = surface===Sand
 scene.background.setHex(sandy ? 0xb9def0 : 0xb8c48e)
 scene.fog.color.setHex(sandy ? 0xffe6c4 : 0xa9ad87)
 scene.fog.density = sandy ? .087 : .066
 sun.color.setHex(sandy ? 0xffe1b2 : 0xffdeb1)
 sun.intensity = sandy ? 3.75 : 3.3
 dust.visible = !sandy
 resetTrail()
}
habitat.onchange=()=>{ changeHabitat(); habitat.blur() }
habitat.onpointerdown=e=>e.stopPropagation()
changeHabitat()
onkeydown=e=>{
 if(e.target===habitat || e.target===beetleChoice)return
 keys.add(e.code)
 if(e.repeat)return
 if(e.code==='KeyE' && !sprintTicks && !keys.has('KeyS')) sprintTicks = 72
 if(e.code==='KeyS') sprintTicks = 0
 if(e.code==='KeyF')debug=!debug
 if(e.code==='Space')slow=!slow
 if(e.code==='KeyR') resetTrail()
}
onkeyup=e=>keys.delete(e.code)
onblur=()=>{keys.clear();drag=false;sprintTicks=0}
onpointerdown=()=>drag=true;onpointerup=()=>drag=false
onpointermove=e=>{if(drag){cameraYaw-=e.movementX*.006;pitch=T.MathUtils.clamp(pitch+e.movementY*.005,.08,1.42)}}
onwheel=e=>zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),1.65,6)
const label=id=>document.getElementById(id)
let prev=performance.now(),acc=0
function frame(now){
 const dt=Math.min(.06,(now-prev)/1000)*(slow?.22:1);prev=now;time+=dt;acc+=dt
 const w=walker
 while(acc>=1/120){
  const drive=keys.has('KeyW')-keys.has('KeyS')
  const turn=keys.has('KeyA')-keys.has('KeyD')
  const step=1/120
  // Two gait steps per tick double the pace while preserving foot contacts.
  if(sprintTicks > 0 && !keys.has('KeyS')){
   w.walkToward(step,cameraYaw,turn/2)
   w.walkToward(step,cameraYaw + turn*Walker.turnRate*step/2,turn/2)
   sprintTicks--
  }else if(drive>0)w.walkToward(step,cameraYaw,turn)
  else w.tick(step,drive,turn)
  cameraYaw+=turn*Walker.turnRate*step
  acc-=step
 }
 const body = beetle.visible ? beetle : unicorn
 body.position.copy(w.p);body.quaternion.copy(w.q)
 feelers.forEach((f,i)=>f.rotation.y=.15*Math.sin(time*4+i*2))
 let failures=0
 w.legs.forEach((l,i)=>{
  const o=limbs[i],swing=w.walking&&l.group===w.group
  poseStagLeg(o, l)
  if (unicorn?.visible) o.thigh.rotateY(Math.PI / 2)
  o.target.visible=debug;o.target.position.copy(swing?l.to:l.foot)
  o.target.material=swing?amber:cyan
  if(Math.abs(l.joint.distanceTo(l.ankle)-l.reference.lowerLength)>.0001)failures++
 })
 dust.position.y=.25*Math.sin(time*.6)
 sun.target.position.copy(w.p);sun.position.copy(w.p).add(new V(9,surface===Sand ? 4 : 5,-3))
 const a=cameraYaw,r=zoom*Math.cos(pitch)
 camera.position.copy(w.p).add(new V(r*Math.sin(a),zoom*Math.sin(pitch),r*Math.cos(a)))
 camera.position.y=Math.max(camera.position.y,surface.ground(camera.position.x,camera.position.z)+.24)
 camera.lookAt(w.p.x,w.p.y+.16,w.p.z)
 const next=drops[count]
 if(next){
  const delta=next.position.clone().sub(w.p);delta.y=0
  const angle=Math.atan2(-delta.x,-delta.z)-cameraYaw
  label('distance').textContent=Math.cos(angle)>.97?'Straight ahead':Math.sin(angle)>0?'↶ Turn left':'Turn right ↷'
  if(delta.length()<.62){next.visible=false;count++}
 }else label('distance').textContent='Trail complete · R to replay'
 label('score').textContent=count+' / 5'
 label('status').textContent=(sprintTicks?'Sprint　':'')+(slow?'0.22×　':'')+(debug?'Cyan · planted　 Amber · landing　 Out of reach · '+failures:'')
 renderer.render(scene,camera);requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
