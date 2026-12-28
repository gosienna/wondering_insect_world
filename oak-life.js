// World units are 2.5 cm. Landmarks stay on the same bark when relief recenters.
function createOakLife(T,scene){
 const V=T.Vector3,up=new V(0,1,0)
 let seed=197
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const ball=new T.SphereGeometry(1,10,7),groups=new Map()
 const cursor=new T.Object3D()
 function stamp(shape,color,position,scale,rotation,roughness=.85){
  const key=shape.uuid+color
  if(!groups.has(key))groups.set(key,{shape,color,roughness,matrices:[]})
  cursor.position.copy(position);cursor.scale.set(...scale)
  cursor.quaternion.copy(rotation||new T.Quaternion())
  cursor.updateMatrix()
  groups.get(key).matrices.push(cursor.matrix.clone())
 }
 const align=d=>new T.Quaternion().setFromUnitVectors(up,d.clone().normalize())
 function barkPoint(f,x,z,offset=0){return f.world(new V(x,f.ground(x,z)+offset,z))}
 function trunkFrame(height,turn=0){
  const radial=OakSurface.rootCrest.p.clone().setY(0).normalize().applyAxisAngle(up,turn)
  const trunk=OakSurface.paths[0]
  const i=trunk.findIndex(p=>p[1]>=height)
  const a=trunk[i-1],b=trunk[i],t=(height-a[1])/(b[1]-a[1])
  const p=new V(a[0],height,a[2]).addScaledVector(radial,T.MathUtils.lerp(a[3],b[3],t))
  return new OakSurface.Frame(p,up)
 }
 // Search around the trunk for bark with room for the camera, clear of the
 // seams where buttress roots join.
 function openTrunkFrame(height){
  for(let i=0;i<36;i++){
   const f=trunkFrame(height,(i%2?1:-1)*Math.ceil(i/2)*Math.PI/18)
   if([-5.5,0,5.5].every(z=>[-3,0,3].every(x=>{
    const p=f.world(new V(x,6,z))
    return f.field(p.x,p.y,p.z)>4.6
   })))return f
  }
  return trunkFrame(height)
 }
 const sap=openTrunkFrame(98),hollow=trunkFrame(158)
 const hollowApproach=new OakSurface.Frame(barkPoint(hollow,0,9),up)
 for(let j=0;j<35;j++){
  const z=(j-17)*.32,x=.35*Math.sin(z*.72)+.07*z
  stamp(ball,0xa65b20,barkPoint(sap,x,z,.06),[.23+.10*Math.cos(z),.11,.48],sap.q,.19)
 }
 // A projecting hollow knot with an open lip, dark inner walls and a recessed back.
 const knotPos=[],knotColors=[],indices=[]
 const rings=[[2.8,-2,0x47392c],[2.4,2.7,0x71553a],[1.85,3.2,0x967653],[1.62,2.7,0x463326],[1.35,.35,0x211a16],[.03,.24,0x130f0b]]
 rings.forEach(([r,h,color],j)=>{
  for(let k=0;k<24;k++){
   const a=k*Math.PI/12,rr=r*(1+.075*Math.sin(3*a)+.04*Math.cos(7*a))
   knotPos.push(rr*Math.cos(a),h+.15*Math.sin(3*a),rr*1.25*Math.sin(a))
   new T.Color(color).toArray(knotColors,(j*24+k)*3)
   if(j){const b=j*24+k,c=j*24+(k+1)%24;indices.push(b-24,c-24,b,b,c-24,c)}
  }
 })
 const knot=new T.BufferGeometry()
 knot.setAttribute('position',new T.Float32BufferAttribute(knotPos,3))
 knot.setAttribute('color',new T.Float32BufferAttribute(knotColors,3));knot.setIndex(indices);knot.computeVertexNormals()
 const chamber=new T.Mesh(knot,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}))
 chamber.position.copy(barkPoint(hollow,0,0));chamber.quaternion.copy(hollow.q)
 chamber.castShadow=chamber.receiveShadow=true;scene.add(chamber)
 for(const f of [OakSurface.rootCrest,sap,hollow]){
  for(let j=0;j<28;j++){
   const x=(random()-.5)*23,z=(random()-.5)*26
   for(let k=0;k<5;k++)stamp(ball,k%2?0x98a080:0x777f63,
    barkPoint(f,x+random()*.7,z+random()*.9,.035),[.15+random()*.35,.045,.22+random()*.24],f.q)
  }
 }
 const stalk=new T.CylinderGeometry(.65,1,1,6),cap=new T.SphereGeometry(1,12,7,0,Math.PI*2,0,Math.PI*.58)
 const leaflet=new T.SphereGeometry(1,7,4)
 for(let i=0;i<130;i++){
  const a=random()*Math.PI*2,r=130+random()*390,x=Math.cos(a)*r,z=Math.sin(a)*r
  const p=new V(x,-3.88,z)
  if(i%4===0){
   for(let k=0;k<4;k++){
    const h=1.2+random()*3,q=p.clone().add(new V(random()*4,0,random()*4))
    stamp(stalk,0xcbbda0,q.clone().addScaledVector(up,h/2),[.22,h,.22])
    stamp(cap,0xb67944,q.addScaledVector(up,h),[h*.48,h*.27,h*.48])
   }
  }else if(i%4===1){
   for(let f=0;f<6;f++){
    const dir=new V(Math.cos(f+a),0,Math.sin(f+a))
    for(let j=1;j<9;j++){
     const t=j/9,m=p.clone().addScaledVector(dir,t*12);m.y+=9*Math.sin(t*1.9)
     for(const sign of [-1,1]){
      const side=new V(dir.z*sign,.25,-dir.x*sign).addScaledVector(dir,.45).normalize()
      const len=2.6*Math.sin(t*Math.PI)
      stamp(leaflet,0x567537,m.clone().addScaledVector(side,len*.5),[.38,len*.58,.16],align(side))
     }
    }
   }
  }else stamp(leaflet,0x936131,p,[1.1,.13,2.4],new T.Quaternion().setFromAxisAngle(up,a))
 }
 function acornCluster(p){
  const end=p.clone().add(new V(.4,-1,.2))
  stamp(stalk,0x675431,p.clone().lerp(end,.5),[.055,p.distanceTo(end),.055],align(p.clone().sub(end)))
  for(let j=0;j<3;j++){
   const nut=end.clone().add(new V((j-1)*.39,-.34-Math.abs(j-1)*.12,.14*Math.sin(j)))
   stamp(ball,0x998340,nut,[.29,.46,.29])
   stamp(cap,0x675739,nut.addScaledVector(up,.18),[.33,.24,.33])
  }
 }
 for(let i=0;i<oakFoliage.instances.length;i+=14){
  const [x,y,z]=oakFoliage.instances[i]
  if(y>800)acornCluster(new V(x,y,z))
 }
 for(const arm of OakSurface.crown){
  const [x,y,z,r]=arm[2];acornCluster(new V(x,y-r,z))
 }
 // Low wooded hills form a stable horizon beyond the neighboring crowns.
 const hillShape=new T.IcosahedronGeometry(1,2)
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16
  stamp(hillShape,0x829890,new V(9200*Math.cos(a),-400,9200*Math.sin(a)),
   [1400+800*random(),650+500*random(),1400+800*random()])
 }
 for(const {shape,color,roughness,matrices} of groups.values()){
  const m=new T.InstancedMesh(shape,new T.MeshStandardMaterial({color,roughness}),matrices.length)
  matrices.forEach((v,i)=>m.setMatrixAt(i,v));m.castShadow=m.receiveShadow=true;scene.add(m)
 }
 const flies=Array.from({length:6},(_,i)=>{
  const o=new T.Group(),body=new T.Mesh(ball,new T.MeshLambertMaterial({color:0x423622}))
  body.scale.set(.047,.046,.12);o.add(body)
  for(const side of [-1,1]){
   const wing=new T.Mesh(leaflet,new T.MeshLambertMaterial({color:0xc0c9b7}))
   wing.scale.set(.11,.012,.045);wing.position.set(side*.09,.035,0);o.add(wing)
  }
  scene.add(o);return {o,f:[sap,hollow,OakSurface.rootCrest][i%3],i}
 })
 const birds=[]
 const wingGeo=new T.BufferGeometry()
 wingGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,3,.7,-1.3,6,.5,.7,0,0,0,6,.5,.7,2,0,1],3))
 const feather=new T.MeshBasicMaterial({color:0x4a4b44,side:T.DoubleSide})
 for(let i=0;i<5;i++){
  const o=new T.Group()
  for(const sign of [-1,1]){const wing=new T.Mesh(wingGeo,feather);wing.scale.x=sign;o.add(wing)}
  scene.add(o);birds.push(o)
 }
 return {sap,hollow:hollowApproach,update(player,t){
  flies.forEach(({o,f,i})=>{
   o.visible=player.distanceToSquared(f.p)<2500
   if(o.visible){o.position.copy(f.world(new V(2*Math.sin(t*1.7+i),3+.55*Math.cos(t*2+i),2*Math.cos(t+i))))
    o.rotation.y=t+i;o.children[1].rotation.z=.6*Math.sin(t*43+i);o.children[2].rotation.z=-o.children[1].rotation.z}
  })
  birds.forEach((o,i)=>{
   const a=t*.08+i*.18;o.position.set(480*Math.cos(a)+i*7,1050+90*Math.sin(a*.8+i),340*Math.sin(a)+i*12)
   o.rotation.y=-a;o.children[0].rotation.z=-.4*Math.sin(t*6+i);o.children[1].rotation.z=-o.children[0].rotation.z
  })
 }}
}

// Quiet forest layers synthesized locally after a player gesture.
function createForestSound(button){
 let context,master,wind,buzz,nextBird=0,enabled=true
 function toggle(){
  enabled=!enabled
  button.textContent=enabled?'Sound on':'Sound off';button.setAttribute('aria-pressed',String(enabled))
  if(master)master.gain.setTargetAtTime(enabled?.34:0,context.currentTime,.12)
 }
 button.onclick=()=>{toggle();button.blur()}
 function start(){
  if(!window.AudioContext)return
  if(context){if(context.state==='suspended')context.resume().catch(()=>{});return}
  context=new AudioContext()
  master=context.createGain();master.gain.value=enabled?.34:0;master.connect(context.destination)
  const buffer=context.createBuffer(1,context.sampleRate*4,context.sampleRate)
  const samples=buffer.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function bed(hz,q){
   const noise=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain()
   noise.buffer=buffer;noise.loop=true;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q
   gain.gain.value=0;noise.connect(filter).connect(gain).connect(master);noise.start();return gain.gain
  }
  wind=bed(1800,.65);buzz=bed(5100,9)
  context.resume().catch(()=>{})
 }
 window.addEventListener('pointerdown',start,{once:true})
 window.addEventListener('keydown',start,{once:true})
 document.addEventListener('visibilitychange',()=>{if(context)(document.hidden?context.suspend():context.resume()).catch(()=>{})})
 return (height,t)=>{
  if(!context||context.state!=='running'||!enabled)return
  const now=context.currentTime
  wind.setTargetAtTime((.021+.058*height)*(.8+.2*Math.sin(t*.71)),now,.25)
  buzz.setTargetAtTime(.03*(1-height)*(.5+.5*Math.sin(t*19))**3,now,.04)
  if(now<nextBird)return
  nextBird=now+4+Math.random()*6
  const hz=1500+Math.random()*800
  for(let i=0;i<3;i++){
   const at=now+.05+i*.17,osc=context.createOscillator(),g=context.createGain()
   osc.frequency.setValueAtTime(hz*(1+.14*i),at);osc.frequency.exponentialRampToValueAtTime(hz*.76,at+.12)
   g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.015+.015*height,at+.025)
   g.gain.exponentialRampToValueAtTime(.0001,at+.12)
   osc.connect(g).connect(master);osc.start(at);osc.stop(at+.13)
   osc.onended=()=>{osc.disconnect();g.disconnect()}
  }
 }
}

// Only far pixels receive a small blur. Depth rejection keeps bark silhouettes sharp.
function createClimbFocus(T,renderer){
 const depth=new T.DepthTexture(1,1)
 const target=new T.WebGLRenderTarget(1,1,{depthTexture:depth,samples:0})
 const size=new T.Vector2(),screen=new T.Scene(),ortho=new T.Camera()
 const uniforms={image:{value:target.texture},depthMap:{value:depth},pixel:{value:new T.Vector2()},
  nearPlane:{value:0},farPlane:{value:0},focus:{value:0}}
 const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 coord;
   uniform sampler2D image,depthMap;uniform vec2 pixel;uniform float nearPlane,farPlane,focus;
   float distanceAt(vec2 p){float z=texture2D(depthMap,p).r;return nearPlane*farPlane/(farPlane-z*(farPlane-nearPlane));}
   void main(){
    float start=focus+6.;float blur=smoothstep(start,start+50.,distanceAt(coord));
    vec3 c=texture2D(image,coord).rgb;float n=1.;
    if(blur>.01){for(int i=0;i<6;i++){float a=float(i)*1.0472;
      vec2 p=coord+pixel*blur*1.75*vec2(cos(a),sin(a));float w=step(start,distanceAt(p));
      c+=w*texture2D(image,p).rgb;n+=w;}}
    gl_FragColor=vec4(c/n,1.);
    #include <colorspace_fragment>
   }`})
 screen.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
 return (scene,camera,distance)=>{
  renderer.getDrawingBufferSize(size)
  if(target.width!==size.x||target.height!==size.y){target.setSize(size.x,size.y);uniforms.pixel.value.set(1/size.x,1/size.y)}
  uniforms.nearPlane.value=camera.near;uniforms.farPlane.value=camera.far;uniforms.focus.value=distance
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  renderer.setRenderTarget(null);renderer.render(screen,ortho)
 }
}
