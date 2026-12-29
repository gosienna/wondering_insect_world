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
scene.background=new T.Color(0x99cff5)
// Low enough to light one side of the trunk and crown and shade the other.
const sunDirection=new T.Vector3(.42,.8,.43).normalize()
const driftClouds=createSky(T,scene,sunDirection)
scene.fog=new T.FogExp2(0xb3d8f0,.00015)
scene.add(new T.HemisphereLight(0xd3e8ff,0x82805b,.68))
const sun=new T.DirectionalLight(0xffe5b3,4.4)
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
const rim=new T.DirectionalLight(0xc6e6ff,.35);rim.position.set(-3,2,-4);scene.add(rim)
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
const trail=new OakTrail(),weather=new Weather()
const life=createOakLife(T,scene,trail)
const drawRain=createRain(T,scene)
const forestSound=createForestSound(document.getElementById('forest-sound'))
const renderClimb=createClimbFocus(T,renderer)
const updateMap=createTreeMap(OakSurface.paths)
const rig=new T.Group();scene.add(rig)
const view=document.getElementById('view')
const beetleChoice=document.getElementById('beetle')
const climb=new Climb({leaves:new LeafCover(oakFoliage.instances),shelters:trail.shelters,trail,weather})
let wide=true,az=-.39,elevation=.08,range=1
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
 if (climb.walker) climb.changeSpecies(beetleChoice.value)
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
let dropping=false
let pitch=.58,zoom=3.95,drag=false
const follow=new ClimbCamera()
const notice=document.getElementById('notice'),fade=document.getElementById('fade')
const grip=document.getElementById('grip'),barkKind=document.getElementById('bark-kind')
let noticeTimer,crackAt=0
const stamina=document.getElementById('stamina')
function announce(text){
 notice.textContent=text;notice.classList.add('on')
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('on'),2200)
}
// Tell the player what the climbing rules just did.
function react(event){
 if(event==='slip')announce('Slipping! Hold Shift to catch the bark')
 if(event==='catch')announce('Caught the bark')
 if(event==='land'&&climb.fell>4)announce('Landed after '+(climb.fell/40).toFixed(1)+' m')
 if(event==='wind')announce('The wind is rising. Rain is coming')
 if(event==='rain')announce('Rain. The bark is getting slippery')
 if(event==='dry')announce('The rain has passed')
 if(event==='crack'){announce('Rotten bark! It is cracking');crackAt=0}
 if(event==='crumble')announce('The rotten bark gave way')
 if(event==='sap')announce('Sticky sap. Pull through or step around it')
 if(event==='tired')announce('Out of stamina. Stand still to rest')
 if(event==='dew'||event==='acorn'){announce(event==='dew'?'Drank some dew':'Ate an acorn');forestSound.play('find')}
 if(event==='shelter')announce('Shelter found. '+climb.shelter.name)
 if(event==='lost'){sprintTicks=0;fade.classList.add('on')}
 if(event==='return'){
  fade.classList.remove('on')
  oak.reset(climb.frame.p);follow.reset(climb.frame)
  announce('Back at the '+climb.shelter.name.toLowerCase())
 }
}
function showGrip(){
 const {under,footing,state,bracing}=climb
 stamina.hidden=climb.stamina>.995
 stamina.classList.toggle('low',climb.spent||climb.stamina<.2)
 stamina.querySelector('small').textContent=climb.resting&&climb.stamina<.995?'Stamina · Resting':'Stamina'
 stamina.querySelector('b').style.width=100*climb.stamina+'%'
 grip.hidden=state!=='climb'||footing>.995&&!bracing&&under.wet<.2&&!under.patch&&under.damp<.2
 if(grip.hidden)return
 const kind=under.sap?'Sticky sap':under.rot?'Rotten bark':under.wet>.2||under.damp>.4?'Wet bark':under.smooth>.4?'Smooth branch':under.moss>.4?'Moss':'Rough bark'
 barkKind.textContent=kind+(bracing?' · Braced':'')
 grip.classList.toggle('low',footing<.45)
 grip.querySelector('b').style.width=100*footing+'%'
}
function resetClimb(destination=OakSurface.base) {
 keys.clear();drag=false
 sprintTicks = 0
 oak.reset(destination.p)
 dropping=false
 climb.heading=0
 climb.place(destination,beetleChoice.value)
 climb.refresh()
 climb.events.length=0
 fade.classList.remove('on')
 pitch=.58;zoom=3.95
 follow.reset(climb.frame)
}
function setView(value){
 wide=value
 document.body.classList.toggle('wide',wide)
 view.textContent=wide?'Start climbing　↑':'View whole oak　·　O'
 view.blur()
 camera.near=wide?5:.025;camera.far=wide?15000:12500
 camera.updateProjectionMatrix()
 scene.fog.color.setHex(0xb3d8f0)
 scene.fog.density=wide?.000105:.00017
 rig.visible=!wide
 // The view of the whole oak pauses the climb in clear light.
 if(wide){oak.soak.value=0;drawRain(camera.position,0,0)}
 contactSun.visible=!wide
 sun.intensity=wide?7.2:5.2
}
view.onpointerdown=e=>e.stopPropagation()
view.onclick=()=>setView(!wide)
const toggleTest=document.getElementById('toggleTest')
const stops=document.getElementById('stops')
const checkpoints=OakSurface.checkpoints()
const routes=Climb.routes()
checkpoints.push({name:'Sap flow',frame:life.sap},{name:'Hollow',frame:life.hollow},
 {name:'Wet shortcut',frame:routes.start},{name:'Drop ledge',frame:routes.ledge},
 {name:'Rotten bark',frame:new OakSurface.Frame(OakTrail.barkPoint(trail.patches.find(p=>p.kind==='rot').frame,0,15),new T.Vector3(0,1,0))})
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
 button.textContent=(i+1)%10+'　'+stop.name
 const height=document.createElement('b')
 height.textContent=(stop.frame.p.y/40).toFixed(1)+' m'
 button.append(height)
 button.onclick=()=>jump(stop)
 stops.append(button)
})
// Bring the weather on without waiting for it.
const rainButton=document.createElement('button')
rainButton.textContent='Start or stop rain'
rainButton.onclick=()=>{
 const next=weather.phase==='rain'?'clear':'rain'
 weather.start(next);react(next==='rain'?'rain':'dry');rainButton.blur()
}
stops.append(rainButton)
resetClimb();setView(true)
onkeydown=e=>{
 if(e.target===beetleChoice||e.metaKey||e.ctrlKey||e.altKey)return
 if(e.code==='KeyT'||e.code==='Escape'){
  if(!e.repeat)testMode(e.code==='KeyT'&&stops.hidden)
  return
 }
 if(!stops.hidden&&/^Digit[0-9]$/.test(e.code)){
  const stop=checkpoints[(Number(e.code.slice(5))+9)%10]
  if(stop&&!e.repeat)jump(stop)
  return
 }
 if(e.target.tagName==='BUTTON'&&['Enter','Space'].includes(e.code))return
 if(e.code==='KeyO'&&!e.repeat)setView(!wide)
 if(wide && ['KeyW','KeyE','Enter'].includes(e.code))setView(false)
 keys.add(e.code)
 if(e.repeat)return
 if(e.code==='KeyE' && !sprintTicks && !keys.has('KeyS') && !climb.spent) sprintTicks = 72
 if(e.code==='KeyS') sprintTicks = 0
 if(e.code==='KeyF')debug=!debug
 if(e.code==='KeyV')slow=!slow
 if(e.code==='Space'&&!wide)dropping=true
 if(e.code==='KeyR') resetClimb()
}
onkeyup=e=>keys.delete(e.code)
onblur=()=>{keys.clear();drag=false;sprintTicks=0}
onpointerdown=()=>drag=true;onpointerup=()=>drag=false
onpointermove=e=>{if(drag&&wide){az-=e.movementX*.006;elevation=T.MathUtils.clamp(elevation+e.movementY*.005,-.12,1.35)}else if(drag){climb.heading-=e.movementX*.006;pitch=T.MathUtils.clamp(pitch+e.movementY*.005,ClimbCamera.lowest,ClimbCamera.highest)}}
onwheel=e=>wide?range=T.MathUtils.clamp(range*Math.exp(e.deltaY*.001),.32,2):zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),...ClimbCamera.zoom)
const label=id=>document.getElementById(id)
let prev=performance.now(),acc=0
// How far wind and rain have dimmed the light, from 0 to 1.
let gloom=0
const rainFog=new T.Color(0x9fb0b4)
function frame(now){
 const dt=Math.min(.06,(now-prev)/1000)*(slow?.22:1);prev=now;time+=dt;acc+=dt
 driftClouds(time,wide?0:gloom)
 if(wide){
  acc=0
  life.update(camera.position,time);forestSound(.5,time)
  oak.update(climb.frame.p,true,dt)
  const distance=range*3050*Math.max(1,1.33/camera.aspect)
  camera.position.set(Math.sin(az)*distance*Math.cos(elevation),1000+distance*Math.sin(elevation),Math.cos(az)*distance*Math.cos(elevation))
  camera.up.copy(up);camera.lookAt(0,1000,0)
  label('status').textContent=''
  oak.updateLeaves(camera.position,time);renderer.render(scene,camera);requestAnimationFrame(frame);return
 }
 while(acc>=1/120){
  const {walker,state,heading}=climb
  const step=1/120,sprint=sprintTicks>0&&!keys.has('KeyS')
  walker.look.lift=keys.has('ArrowUp')-keys.has('ArrowDown')
  walker.look.turn=keys.has('ArrowLeft')-keys.has('ArrowRight')
  walker.look.jaw=keys.has('KeyQ')-keys.has('KeyC')
  climb.tick(step,{drive:keys.has('KeyW')-keys.has('KeyS'),strafe:keys.has('KeyD')-keys.has('KeyA'),
   sprint,brace:keys.has('ShiftLeft')||keys.has('ShiftRight'),drop:dropping})
  dropping=false
  if(sprint)sprintTicks--
  // Landing changes what the heading is measured from. Turn the camera to match.
  if(state==='air'&&climb.state==='climb')follow.q.multiply(new T.Quaternion().setFromAxisAngle(up,heading-climb.heading))
  climb.events.splice(0).forEach(react)
  acc-=step
 }
 const w=climb.walker,surface=climb.frame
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
 scene.fog.color.setHex(0xb3d8f0).lerp(new T.Color(0xd2debd),1-exposure)
 gloom=Math.max(weather.rain,.35*T.MathUtils.smoothstep(weather.wind,.3,.75))
 scene.fog.density*=1+1.6*gloom
 scene.fog.color.lerp(rainFog,.65*gloom)
 sun.intensity=(5+.8*exposure)*(1-.4*gloom)
 contactSun.intensity=.35*(1-.4*gloom)
 oak.soak.value=weather.damp
 const cracking=climb.state==='climb'&&climb.under.rot
 if(cracking&&time>crackAt){forestSound.play('crack');crackAt=time+.12+.6*climb.under.patch.strength}
 life.update(player,time);forestSound(exposure,time,weather)
 oak.update(player,false,dt)
 updateMap(player)
 contactSun.target.position.copy(player);contactSun.position.copy(player).addScaledVector(sunDirection,30)
 follow.update(camera,surface,player,w.bodyLift,{yaw:climb.heading,pitch,zoom},dt)
 drawRain(camera.position,time,weather.rain)
 showGrip()
 label('hint').textContent='English oak　·　'+(player.y/40).toFixed(2)+' m'
 label('status').textContent=(sprintTicks?'Sprint　':'')+(slow?'0.22×　':'')+(debug?'Cyan · planted　 Amber · landing　 Out of reach · '+failures:'')
 oak.updateLeaves(camera.position,time,weather.wind);renderClimb(scene,camera,camera.position.distanceTo(player));requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
