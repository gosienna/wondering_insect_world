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
scene.background=new T.Color(0xb4def1)
new T.TextureLoader().load(summerSkyImage, sky=>{
 sky.mapping=T.EquirectangularReflectionMapping
 sky.colorSpace=T.SRGBColorSpace
 scene.background=sky
})
const sunDirection=new T.Vector3(.07,1,-.06).normalize()
scene.fog=new T.FogExp2(0xc9e3eb,.00015)
scene.add(new T.HemisphereLight(0xe4f2ff,0x82805b,.86))
const sun=new T.DirectionalLight(0xffe5b3,3.1)
sun.castShadow=true
// Cache the mature oak's projection so leaves high above the beetle shade
// the trunk and meadow in both views.
sun.target.position.set(0,820,0)
sun.position.copy(sun.target.position).addScaledVector(sunDirection,3200)
Object.assign(sun.shadow.camera,{left:-1820,right:1820,top:1820,bottom:-1820,near:50,far:5800})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(4096,4096)
sun.shadow.normalBias=.32
sun.shadow.bias=-.00009
sun.shadow.autoUpdate=false
sun.shadow.needsUpdate=true
// This light and the rim pass through the leaves, so keep both faint in the shade.
const contactSun=new T.DirectionalLight(0xffe5b3,.35)
contactSun.castShadow=true
Object.assign(contactSun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.1,far:48})
contactSun.shadow.camera.updateProjectionMatrix()
contactSun.shadow.mapSize.set(1024,1024)
contactSun.shadow.normalBias=.012
scene.add(contactSun,contactSun.target)
scene.add(sun,sun.target)
const rim=new T.DirectionalLight(0xc6e6ff,.5);rim.position.set(-3,2,-4);scene.add(rim)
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
const oak=createOakView(T,scene,()=>{
 sun.shadow.needsUpdate=true
 renderer.render(scene,camera)
})
const life=createOakLife(T,scene)
const forestSound=createForestSound(document.getElementById('forest-sound'))
const renderClimb=createClimbFocus(T,renderer)
const updateMap=createTreeMap(OakSurface.paths)
const rig=new T.Group();scene.add(rig)
const view=document.getElementById('view')
const beetleChoice=document.getElementById('beetle')
let surface=OakSurface.base,walker,wide=true,az=-.39,elevation=.08,range=1
const {body:beetle, shell:stagShell, feelers, limbs} = createStag(T)
rig.add(beetle)
let unicorn
function changeBeetle() {
 const useUnicorn = beetleChoice.value === 'unicorn'
 if (useUnicorn && !unicorn) {
  unicorn = createBeetleShell(T, unicornModel, 'Unicorn beetle', necks.unicorn)
  rig.add(unicorn)
 }
 beetle.visible = !useUnicorn
 document.getElementById('jaw-keys').hidden = useUnicorn
 if (unicorn) unicorn.visible = useUnicorn
 if (walker) walker = new Walker(walker.yaw, surface.ground, beetleChoice.value, walker.p)
 document.getElementById('beetle-name').textContent = beetleChoice.selectedOptions[0].textContent
}
beetleChoice.onchange = () => { changeBeetle(); beetleChoice.blur() }
beetleChoice.onpointerdown = e => e.stopPropagation()
changeBeetle()
let debug=false,slow=false,time=0
const cyan=new T.MeshBasicMaterial({color:0x46fff6}),amber=new T.MeshBasicMaterial({color:0xff9c21})
for (const part of limbs) {
  rig.add(part.thigh, part.shin, part.toes, part.foot)
  part.target = oval(rig,cyan,0,0,0,.045,.045,.045)
}
const dustGeo=new T.BufferGeometry()
dustGeo.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:2700},(_,i)=>i%3===1?rand()*6:rand()*32-16),3))
const dust=new T.Points(dustGeo,new T.PointsMaterial({size:.025,color:0xffefab}));rig.add(dust)
const keys=new Set()
let sprintTicks = 0
// Below lowestOrbit the camera stays above the bark and tilts up instead.
const lowestOrbit=.08
let cameraYaw=0,pitch=.65,zoom=3.95,drag=false
function resetClimb(destination=OakSurface.base) {
 keys.clear();drag=false
 sprintTicks = 0
 oak.reset(destination.p)
 surface=destination
 walker = new Walker(0,surface.ground,beetleChoice.value)
 cameraYaw=0;pitch=.58;zoom=3.95
}
function setView(value){
 wide=value
 document.body.classList.toggle('wide',wide)
 view.textContent=wide?'Start climbing　↑':'View whole oak　·　O'
 view.blur()
 camera.near=wide?5:.025;camera.far=wide?15000:12500
 camera.updateProjectionMatrix()
 scene.fog.color.setHex(0xc9e3eb)
 scene.fog.density=wide?.000105:.00017
 rig.visible=!wide
 contactSun.visible=!wide
 sun.intensity=wide?4.3:3.7
}
view.onpointerdown=e=>e.stopPropagation()
view.onclick=()=>setView(!wide)
const toggleTest=document.getElementById('toggleTest')
const stops=document.getElementById('stops')
const checkpoints=OakSurface.checkpoints()
checkpoints.push({name:'Sap flow',frame:life.sap},{name:'Hollow knot',frame:life.hollow})
function testMode(enabled){
 stops.hidden=!enabled
 toggleTest.setAttribute('aria-expanded',String(enabled))
 toggleTest.blur()
}
function jump(stop){
 resetClimb(stop.frame)
 setView(false)
 stops.querySelector(':focus')?.blur()
}
document.getElementById('test').onpointerdown=e=>e.stopPropagation()
toggleTest.onclick=()=>testMode(stops.hidden)
checkpoints.forEach((stop,i)=>{
 const button=document.createElement('button')
 button.textContent=(i+1)+'　'+stop.name
 const height=document.createElement('b')
 height.textContent=(stop.frame.p.y/40).toFixed(1)+' m'
 button.append(height)
 button.onclick=()=>jump(stop)
 stops.append(button)
})
resetClimb();setView(true)
onkeydown=e=>{
 if(e.target===beetleChoice||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.code==='KeyT'||e.code==='Escape'){
  if(!e.repeat)testMode(e.code==='KeyT'&&stops.hidden)
  return
 }
 if(!stops.hidden&&/^Digit[1-7]$/.test(e.code)){
  const stop=checkpoints[Number(e.key)-1]
  if(stop&&!e.repeat)jump(stop)
  return
 }
 if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(e.code))return
 if(e.code==='KeyO'&&!e.repeat)setView(!wide)
 if(wide && ['KeyW','KeyE','Enter'].includes(e.code))setView(false)
 keys.add(e.code)
 if(e.repeat)return
 if(e.code==='KeyE' && !sprintTicks && !keys.has('KeyS')) sprintTicks = 72
 if(e.code==='KeyS') sprintTicks = 0
 if(e.code==='KeyF')debug=!debug
 if(e.code==='Space')slow=!slow
 if(e.code==='KeyR') resetClimb()
}
onkeyup=e=>keys.delete(e.code)
onblur=()=>{keys.clear();drag=false;sprintTicks=0}
onpointerdown=()=>drag=true;onpointerup=()=>drag=false
onpointermove=e=>{if(drag&&wide){az-=e.movementX*.006;elevation=T.MathUtils.clamp(elevation+e.movementY*.005,-.12,1.35)}else if(drag){cameraYaw-=e.movementX*.006;pitch=T.MathUtils.clamp(pitch+e.movementY*.005,-1.4,1.5)}}
onwheel=e=>wide?range=T.MathUtils.clamp(range*Math.exp(e.deltaY*.001),.32,2):zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),1.65,6)
const label=id=>document.getElementById(id)
let prev=performance.now(),acc=0
function frame(now){
 const dt=Math.min(.06,(now-prev)/1000)*(slow?.22:1);prev=now;time+=dt;acc+=dt
 if(wide){
  acc=0
  life.update(camera.position,time);forestSound(.5,time)
  oak.update(surface.p,true,dt)
  const distance=range*3050*Math.max(1,1.33/camera.aspect)
  camera.position.set(Math.sin(az)*distance*Math.cos(elevation),1000+distance*Math.sin(elevation),Math.cos(az)*distance*Math.cos(elevation))
  camera.up.copy(up);camera.lookAt(0,1000,0)
  label('status').textContent=''
  oak.updateLeaves(camera.position,time);renderer.render(scene,camera);requestAnimationFrame(frame);return
 }
 const w=walker
 while(acc>=1/120){
  const drive=keys.has('KeyW')-keys.has('KeyS')
  const turn=keys.has('KeyA')-keys.has('KeyD')
  const step=1/120
  w.look.lift=keys.has('ArrowUp')-keys.has('ArrowDown')
  w.look.turn=keys.has('ArrowLeft')-keys.has('ArrowRight')
  w.look.jaw=keys.has('KeyQ')-keys.has('KeyC')
  // Two gait steps per tick double the pace while preserving foot contacts.
  if(sprintTicks > 0 && !keys.has('KeyS')){
   w.walkToward(step,cameraYaw,turn/2)
   w.walkToward(step,cameraYaw + turn*Walker.turnRate*step/2,turn/2)
   sprintTicks--
  }else if(drive>0)w.walkToward(step,cameraYaw,turn)
  else w.tick(step,drive,turn)
  cameraYaw+=turn*Walker.turnRate*step
  if(Math.hypot(w.p.x,w.p.z)>.65)surface=surface.advance(w)
  acc-=step
 }
 const body = beetle.visible ? beetle : unicorn
 body.position.copy(w.p);body.quaternion.copy(w.q)
 poseNeck(beetle.visible ? stagShell : unicorn, w.neckAngles)
 feelers.forEach((f,i)=>f.rotation.y=.15*Math.sin(time*4+i*2))
 let failures=0
 w.legs.forEach((l,i)=>{
  const o=limbs[i],swing=w.walking&&l.group===w.group
  poseStagLeg(o, l)
  o.target.visible=debug;o.target.position.copy(swing?l.to:l.foot)
  o.target.material=swing?amber:cyan
  if(Math.abs(l.joint.distanceTo(l.ankle)-l.reference.lowerLength)>.0001)failures++
 })
 dust.rotation.y=.06*Math.sin(time*.13)
 dust.position.set(.55*Math.sin(time*.37),.3*Math.sin(time*.6),.5*Math.cos(time*.42))
 rig.position.copy(surface.p);rig.quaternion.copy(surface.q)
 const player=surface.world(w.p)
 const exposure=T.MathUtils.smoothstep(player.y/40,2,45)
 scene.fog.density=.00024-.00013*exposure
 scene.fog.color.setHex(0xc9e3eb).lerp(new T.Color(0xd2debd),1-exposure)
 sun.intensity=3.5+.6*exposure
 life.update(player,time);forestSound(exposure,time)
 oak.update(player,false,dt)
 updateMap(player)
 contactSun.target.position.copy(player);contactSun.position.copy(player).addScaledVector(sunDirection,30)
 const orbit=Math.max(pitch,lowestOrbit)
 const a=cameraYaw,r=zoom*Math.cos(orbit)
 const aim=player.clone().addScaledVector(surface.n,.16-w.bodyLift)
 const offset=new V(r*Math.sin(a),zoom*Math.sin(orbit)-.16,r*Math.cos(a)).applyQuaternion(surface.q)
 const sample=new V()
 for(let i=1;i<=32;i++){
  sample.copy(aim).addScaledVector(offset,i/32)
  const gap=surface.field(sample.x,sample.y,sample.z)
  if(gap<2.15){
   const base=sample.clone().addScaledVector(OakSurface.normal(sample,surface.field),-gap)
   if(gap<OakSurface.grain(base.x,base.y,base.z,surface.field.nearby)+.1){
    offset.multiplyScalar(Math.max(1,i-1)/32);break
   }
  }
 }
 camera.position.copy(aim).add(offset)
 camera.up.copy(surface.n)
 // Pivot about the camera itself for the part of the drag past the bark.
 const sight=aim.clone().sub(camera.position)
 const right=sight.clone().cross(surface.n).normalize()
 camera.lookAt(sight.applyAxisAngle(right,orbit-pitch).add(camera.position))
 label('hint').textContent='English oak　·　'+(player.y/40).toFixed(2)+' m'
 label('status').textContent=(sprintTicks?'Sprint　':'')+(slow?'0.22×　':'')+(debug?'Cyan · planted　 Amber · landing　 Out of reach · '+failures:'')
 oak.updateLeaves(camera.position,time);renderClimb(scene,camera,camera.position.distanceTo(player));requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
