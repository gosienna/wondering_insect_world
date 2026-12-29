// World units are 2.5 cm. Landmarks stay on the same bark when relief recenters.
function createOakLife(T,scene,trail){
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
 const {barkPoint}=OakTrail,{sapFlow:sap,hollows,shelters}=trail,hollow=hollows[0]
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
 const knotMaterial=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true})
 // The first shelter is the carved hollow, drawn by hollow.js.
 for(const f of hollows.slice(1)){
  const chamber=new T.Mesh(knot,knotMaterial)
  chamber.position.copy(barkPoint(f,0,0));chamber.quaternion.copy(f.q)
  chamber.castShadow=chamber.receiveShadow=true;scene.add(chamber)
 }
 for(const f of [OakSurface.rootCrest,sap,hollow]){
  for(let j=0;j<28;j++){
   let x=(random()-.5)*23,z=(random()-.5)*26
   if(f===hollow){
    // Ring the hollow instead of growing across its mouth.
    const a=random()*Math.PI*2,r=1+random()*.3
    const [w,h]=OakSurface.hollow.reach
    x=r*w*Math.cos(a);z=r*h*Math.sin(a)
   }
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
 // Water beads mark the slippery seeps, so they show even in deep shade.
 // They come last to leave the random placement of the other scenery alone.
 for(const s of OakSurface.seeps){
  const side=new V(s.az,0,-s.ax)
  for(let down=5;down<s.length-4;down+=8){
   const at=new V(s.x+s.ax*(s.reach-30),s.top-down,s.z+s.az*(s.reach-30))
   const f=new OakSurface.Frame(at,up)
   for(let i=0;i<90;i++){
    const p=barkPoint(f,(random()-.5)*2.2*s.width,(random()-.5)*8,.02)
    if(OakSurface.wet(p.x,p.y,p.z)<.6)continue
    const r=.05+.1*random()**2
    stamp(ball,0xb9d8dc,p,[r,r*.6,r*1.3],f.q,.05)
   }
  }
 }
 // A film that follows the bark inside a patch, dips at the edge and ends there,
 // since the coarser bark drawn from afar sits too low to hide the rest.
 function film(patch,material,thickness){
  const {frame:f,width,length}=patch,columns=44,rows=Math.round(columns*length/width),pos=[],index=[],depths=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
   const x=(i/columns-.5)*2.5*width,z=(j/rows-.5)*2.5*length
   const lump=.75+.25*Math.sin(x*2.3+1.4*Math.sin(z*1.1))*Math.sin(z*1.7+x)
   const depth=Math.min(1,3*patch.at(barkPoint(f,x,z)))
   pos.push(...barkPoint(f,x,z,thickness*lump*depth-.12*(1-depth)).toArray())
   depths.push(depth)
   const c=j*(columns+1)+i,d=c-columns-1
   if(i&&j&&depths[c]+depths[c-1]+depths[d]+depths[d-1]>0){index.push(d-1,c-1,d,d,c-1,c)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals()
  const m=new T.Mesh(g,material);m.receiveShadow=true;scene.add(m)
 }
 // Sticky sap shines amber.
 const sapMaterial=new T.MeshStandardMaterial({color:0xc07018,roughness:.08,emissive:0x4a2203,emissiveIntensity:.5,transparent:true,opacity:.86,side:T.DoubleSide})
 const deadWood=new T.MeshStandardMaterial({color:0x5e4530,roughness:1,side:T.DoubleSide})
 for(const patch of trail.patches)if(patch.kind==='rot')film(patch,deadWood,.05);else if(patch.frame!==sap)film(patch,sapMaterial,.2)
 // Rotten bark is pale and flaking, over dark wood that stays behind.
 const flake=new T.CylinderGeometry(.75,.9,.16,5),flakeMaterial=new T.MeshStandardMaterial({roughness:1})
 const rotten=trail.patches.filter(patch=>patch.kind==='rot').map(patch=>{
  const {frame:f,width,length}=patch,count=620
  const plates=new T.InstancedMesh(flake,flakeMaterial,count),rest=[]
  for(let i=0;i<count;i++){
   const a=random()*2*Math.PI,r=Math.sqrt(random()),x=r*Math.cos(a)*width,z=r*Math.sin(a)*length
   const tilt=new T.Quaternion().setFromEuler(new T.Euler((random()-.5)*.5,random()*6,(random()-.5)*.5))
   const q=f.q.clone().multiply(tilt),scale=new V(.14+.24*random(),.3+.4*random(),.2+.42*random())
   rest.push({p:barkPoint(f,x,z,.08),q,scale,spin:random()*8-4,out:3+5*random()})
   plates.setColorAt(i,new T.Color([0xb5a88e,0x94866f,0xc9c0aa][i%3]).multiplyScalar(.75+.4*random()))
  }
  plates.castShadow=plates.receiveShadow=true;plates.frustumCulled=false
  scene.add(plates)
  const pose=age=>{
   rest.forEach(({p,q,scale,spin,out},i)=>{
    cursor.position.copy(p).addScaledVector(f.n,out*age);cursor.position.y-=45*age*age
    cursor.quaternion.copy(q);cursor.rotateX(spin*age);cursor.scale.copy(scale)
    cursor.updateMatrix();plates.setMatrixAt(i,cursor.matrix)
   })
   plates.instanceMatrix.needsUpdate=true
  }
  pose(0)
  return {patch,plates,pose,fell:null}
 })
 // Dew and acorns come and go, so each is its own small group.
 const dewMaterial=new T.MeshStandardMaterial({color:0xbfe9f5,roughness:.03,emissive:0x3f7f95,emissiveIntensity:.55,transparent:true,opacity:.82})
 const nutMaterial=new T.MeshStandardMaterial({color:0xa9843a,roughness:.4}),cupMaterial=new T.MeshStandardMaterial({color:0x5d4a30,roughness:.95})
 const finds=trail.items.map(item=>{
  const o=new T.Group(),f=item.frame
  const add=(shape,material,x,y,z,...scale)=>{const m=new T.Mesh(shape,material);m.position.set(x,y,z);m.scale.set(...scale);m.castShadow=true;o.add(m);return m}
  if(item.kind==='dew')for(const [x,z,r] of [[0,0,.62],[.8,.35,.36],[-.6,.6,.3],[.2,-.8,.26]])add(ball,dewMaterial,x,r*.75,z,r,r*.85,r)
  else{
   add(ball,nutMaterial,0,.6,.35,.62,.62,.95)
   add(cap,cupMaterial,0,.6,-.2,.72,.8,.72).rotation.x=-Math.PI/2
  }
  o.position.copy(barkPoint(f,0,0));o.quaternion.copy(f.q);scene.add(o)
  return {item,o}
 })
 function updateTrail(t){
  for(const {item,o} of finds)o.visible=item.wait<=0
  for(const r of rotten){
   const {patch,plates}=r
   if(patch.strength>0){
    if(r.fell!==null){r.fell=null;r.pose(0)}
    plates.visible=true
    const shake=patch.strength<1?.05*(1.2-patch.strength):0
    plates.position.set(shake*Math.sin(t*61),shake*Math.sin(t*47),shake*Math.sin(t*53))
   }else{
    r.fell??=t
    plates.visible=t-r.fell<3
    if(plates.visible)r.pose(t-r.fell)
   }
  }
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
 return {sap,hollow:shelters[0].frame,update(player,t){
  updateTrail(t)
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

// Streaks fill a box that travels with the camera, while each keeps its own
// place in the world as the camera moves.
function createRain(T,scene){
 const count=2600,start=[],end=[]
 for(let i=0;i<count;i++){
  const p=[Math.random(),Math.random(),Math.random()]
  start.push(...p,...p);end.push(0,1)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(start,3))
 geometry.setAttribute('end',new T.Float32BufferAttribute(end,1))
 const uniforms={eye:{value:new T.Vector3()},time:{value:0},amount:{value:0}}
 const rain=new T.LineSegments(geometry,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`attribute float end;uniform vec3 eye;uniform float time;varying float fade;
   void main(){
    vec3 size=vec3(34.,40.,34.),fall=vec3(9.,-85.,4.);
    vec3 p=mod(position*size+fall*time-eye,size)-size*.5;
    fade=1.-smoothstep(9.,18.,length(p));
    gl_Position=projectionMatrix*viewMatrix*vec4(eye+p-fall*end*.016,1.);
   }`,
  fragmentShader:`uniform float amount;varying float fade;
   void main(){gl_FragColor=vec4(.78,.87,.93,.42*amount*fade);}`}))
 rain.frustumCulled=false;rain.visible=false;scene.add(rain)
 return (eye,time,amount)=>{
  rain.visible=amount>.01
  // Keep the numbers small enough for the shader. Every period wraps exactly.
  uniforms.eye.value.copy(eye);uniforms.time.value=time%680;uniforms.amount.value=amount
 }
}

// Quiet forest layers synthesized locally after a player gesture.
function createForestSound(button){
 let context,master,wind,buzz,rain,snap,nextBird=0,enabled=true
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
  wind=bed(1800,.65);buzz=bed(5100,9);rain=bed(3400,.25);snap=bed(1500,1.2)
  context.resume().catch(()=>{})
 }
 window.addEventListener('pointerdown',start,{once:true})
 window.addEventListener('keydown',start,{once:true})
 document.addEventListener('visibilitychange',()=>{if(context)(document.hidden?context.suspend():context.resume()).catch(()=>{})})
 function layers(height,t,weather={rain:0,wind:.15}){
  if(!context||context.state!=='running'||!enabled)return
  const now=context.currentTime
  wind.setTargetAtTime((.021+.058*height)*(.8+.2*Math.sin(t*.71))*(.7+2.6*weather.wind),now,.25)
  rain.setTargetAtTime(.16*weather.rain,now,.4)
  buzz.setTargetAtTime(.03*(1-weather.rain)*(1-height)*(.5+.5*Math.sin(t*19))**3,now,.04)
  if(now<nextBird||weather.rain>.3)return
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
 // A dry crack from rotten bark, or two notes for a find.
 layers.play=name=>{
  if(!context||context.state!=='running'||!enabled)return
  const now=context.currentTime
  if(name==='crack'){
   snap.cancelScheduledValues(now);snap.setValueAtTime(.7,now);snap.setTargetAtTime(0,now+.01,.025)
   return
  }
  [660,990].forEach((hz,i)=>{
   const at=now+i*.09,osc=context.createOscillator(),g=context.createGain()
   osc.frequency.value=hz
   g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.09,at+.02);g.gain.exponentialRampToValueAtTime(.0001,at+.3)
   osc.connect(g).connect(master);osc.start(at);osc.stop(at+.32)
   osc.onended=()=>{osc.disconnect();g.disconnect()}
  })
 }
 return layers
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
