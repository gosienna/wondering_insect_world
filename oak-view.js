// Oak leaf blade lengths in game units (40 units per metre).
const oakLeafMin=.07*40,oakLeafMax=.20*40
// Render Blender's mature tree in the same 40-units-per-metre coordinates as contact.
function createOakView(T,scene,drawSunShadow){
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(decode(oakMesh[0])),v=>v/15),3))
 geometry.setAttribute('color',new T.BufferAttribute(new Uint8Array(decode(oakMesh[1])),3,true))
 geometry.setIndex(new T.BufferAttribute(new Uint32Array(decode(oakMesh[2])),1))
 const updateLeaves=installOakLeaves(T,scene,drawSunShadow)
 geometry.computeVertexNormals()
 // World-space projection keeps the bark fixed as the contact frame moves.
 // The exported crown uses green vertex colors for leaves and brown for wood.
 const grain=OakSurface.createGrain(T)
 grain.wrapS=grain.wrapT=T.RepeatWrapping
 grain.anisotropy=4
 const size=224,area=size*size
 function repeatMap(data,format){
  const tex=new T.DataTexture(data,size,size,format)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
 }
 const barkLayers=[0,1,2].map(layer=>{
  const start=layer*area,pixels=new Uint8Array(area*4),relief=new Uint8Array(area*2)
  for(let i=0;i<area;i++){
   for(let c=0;c<3;c++){
    const v=OakSurface.barkColor[(start+i)*3+c]/255
    pixels[i*4+c]=Math.round(255*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4))
   }
   pixels[i*4+3]=OakSurface.barkDetail[(start+i)*2]
   relief[i*2]=OakSurface.heights[start+i]
   relief[i*2+1]=OakSurface.barkOcclusion[start+i]
  }
  return {color:repeatMap(pixels,T.RGBAFormat),
          height:repeatMap(relief,T.RGFormat)}
 })
 const crust=BarkDetail.createTexture(T)
 const soak={value:0}
 function barkMaterial(crown){
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:crown?T.DoubleSide:T.FrontSide})
  material.customProgramCacheKey=()=>crown?'oak-crown':'oak-relief'
  material.onBeforeCompile=shader=>{
   shader.uniforms.barkTex={value:grain}
   shader.uniforms.soak=soak
   barkLayers.forEach((layer,i)=>{
    shader.uniforms['albedo'+i]={value:layer.color}
    shader.uniforms['ridge'+i]={value:layer.height}
   })
   const vary='varying vec3 woodP, woodN;\n'+(crown?'':'varying vec3 barkFinish, limbS;\nvarying vec4 limbP, limbA;\n')
   shader.vertexShader=vary+(crown?'':'attribute vec3 finish, limbSide;\nattribute vec4 limbPos, limbAxis;\n')+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n woodP = position; woodN = normal;'+(crown?'':' barkFinish = finish; limbP = limbPos; limbA = limbAxis; limbS = limbSide;'))
   shader.fragmentShader=vary+`
    uniform float soak;
    uniform sampler2D barkTex, albedo0, albedo1, albedo2, ridge0, ridge1, ridge2;
    vec4 woodProjection(sampler2D tex,vec3 p,vec3 w){
     return texture2D(tex,p.zy)*w.x+texture2D(tex,p.xz)*w.y+texture2D(tex,p.xy)*w.z;
    }
    vec3 projection(vec3 p,vec3 weights){
     return texture2D(barkTex,p.zy).rgb*weights.x+
            texture2D(barkTex,p.xz).rgb*weights.y+
            texture2D(barkTex,p.xy).rgb*weights.z;
    }
   `+shader.fragmentShader.replace('#include <lights_physical_fragment>',`
    // Rain darkens the wood and makes it shine.
    diffuseColor.rgb*=1.-.42*soak*wood;
    roughnessFactor*=1.-.5*soak*wood;
    #include <lights_physical_fragment>
   `).replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    reflectedLight.indirectDiffuse *= ${crown?'mix(1.,ridgeAndOcclusion.y,wood)':'barkFinish.z'};
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    ${crown?'roughnessFactor=mix(roughnessFactor,mix(.65,1.,barkSample.a),wood);':'roughnessFactor=mix(.65,1.,barkFinish.x);'}
   `).replace('#include <color_fragment>',`
    #include <color_fragment>
    float wood=${crown?'step(vColor.g, vColor.r)':'1.0'};
    vec3 weights=pow(abs(woodN),vec3(5.0));
    weights/=max(.001,dot(weights,vec3(1.0)));
    float fine=projection(woodP/3.4,weights).r;
    ${crown?'':`
    // Turn the surface normal into straightened-limb axes: side, along, side.
    vec3 limbY=normalize(limbA.xyz),limbX=normalize(limbS-limbY*dot(limbS,limbY));
    mat3 limbAxes=mat3(limbX,limbY,cross(limbY,limbX));
    vec3 limbWeights=pow(abs(woodN*limbAxes),vec3(5.));
    limbWeights/=max(.001,dot(limbWeights,vec3(1.)));
    fine=mix(fine,projection(limbP.xyz/3.4,limbWeights).r,limbP.w);`}
    float coarse=projection(woodP/vec3(19.,35.,19.),weights).g;
    float fleck=projection(woodP/vec3(73.,106.,73.),weights).b;
    float fissure=smoothstep(.11,.67,coarse);
    float ridge=.5;
    ${crown?`
    vec3 p=woodP+vec3(.76*sin(.13*woodP.y+.21*woodP.z),
                     .93*sin(.11*woodP.x+.15*woodP.z),
                     .68*sin(.17*woodP.x-.14*woodP.y));
    vec3 blend=pow(abs(woodN),vec3(4.));
    blend/=max(.001,dot(blend,vec3(1.)));
    p=p/16.+.19*sin(woodP.yzx*.037+woodP.zxy*.021);
    float elevation=woodP.y/40.+.55*sin(.013*woodP.x+.009*woodP.z)+.3*sin(.007*woodP.z-.004*woodP.x);
    vec3 weightsByHeight=vec3(1.-smoothstep(7.5,12.5,elevation),0.,smoothstep(32.5,37.5,elevation));
    weightsByHeight.y=1.-weightsByHeight.x-weightsByHeight.z;
    vec4 barkSample=vec4(0.);
    vec2 ridgeAndOcclusion=vec2(0.);
    ${['x','y','z'].map((axis,i)=>`
    if(weightsByHeight.${axis}>0.){
     barkSample+=weightsByHeight.${axis}*woodProjection(albedo${i},p,blend);
     ridgeAndOcclusion+=weightsByHeight.${axis}*woodProjection(ridge${i},p,blend).rg;
    }`).join('')}
    ridge=ridgeAndOcclusion.x;
    float moss=.62*smoothstep(.62,.90,fleck);
    vec3 albedo=mix(barkSample.rgb*1.45,vec3(.13,.20,.056),moss);
    albedo*=.53+.59*smoothstep(.0,.86,ridge);
    diffuseColor.rgb=mix(diffuseColor.rgb,albedo,wood);
    `:''}
    diffuseColor.rgb*=mix(1.,.84+.26*fine,wood);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 a=cross(dy,normal),b=cross(normal,dx);
    float det=dot(dx,a);
    float relief=${crown?'.004*fine+.085*coarse+.026*fissure+.32*ridge':'(.006+.025*barkFinish.y)*fine'};
    vec3 slope=dFdx(relief)*a+dFdy(relief)*b;
    normal=normalize(normal-wood*sign(det)*slope/max(abs(det),.00000001));
   `)
   if(!crown)BarkDetail.install(shader,crust)
   OakHollow.openBark(shader)
  }
  return material
 }
 OakHollow.create(T,scene,crust)
 const tree=new T.Mesh(geometry,barkMaterial(true))
 const crown=terminalCrown(T,tree.material)
 tree.castShadow=tree.receiveShadow=crown.castShadow=crown.receiveShadow=true
 scene.add(tree,crown)
 const floor=new T.Mesh(new T.CircleGeometry(12500,96),new T.MeshStandardMaterial({color:0x788446}))
 floor.receiveShadow=true
 floor.rotation.x=-Math.PI/2;floor.position.y=OakSurface.soil;scene.add(floor)
 // A soft pool of shade beneath the crown.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256
 const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(128,128,0,128,128,128)
 gradient.addColorStop(0,'#151b0efa');gradient.addColorStop(.27,'#1a251597');gradient.addColorStop(1,'#1a251500')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256)
 const shade=new T.Mesh(new T.PlaneGeometry(1600,1200),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.4}))
 shade.rotation.x=-Math.PI/2;shade.position.set(-125,-3,0)
 createMeadow(T,scene,floor,shade.material.map)
 const material=barkMaterial(false)
 const layers=[.08,.27,.9].map((step,level)=>{
  const mesh=new T.Mesh(new T.BufferGeometry(),material)
  mesh.castShadow=level===0
  mesh.receiveShadow=true
  mesh.visible=false
  scene.add(mesh)
  return {mesh,step,level,center:null}
 })
 function install(layer,mesh){
  const geometry=new T.BufferGeometry()
  for(const name of ['position','color'])geometry.setAttribute(name,new T.BufferAttribute(mesh[name],3))
  for(const [name,items] of [['finish',3],['limbPos',4],['limbAxis',4],['limbSide',3]]){
   geometry.setAttribute(name,new T.BufferAttribute(mesh[name],items))
  }
  geometry.setIndex(new T.BufferAttribute(mesh.index,1))
  if(mesh.normal)geometry.setAttribute('normal',new T.BufferAttribute(mesh.normal,3))
  else geometry.computeVertexNormals()
  layer.mesh.geometry.dispose()
  layer.mesh.geometry=geometry
 }
 const stream=createBarkStream(T,layers,install)
 return {...stream,updateLeaves,soak}
}

// Keep a single build in flight. A jump can cancel it and immediately rebuild
// at the destination. Both HTTP and file playback use the same patch centers.
function createBarkStream(T,layers,install){
 let worker=null,pending=null,wide=true
 let useWorker=location.protocol!=='file:' && typeof Worker!=='undefined'
 const velocity=new T.Vector3(),last=new T.Vector3(),ahead=new T.Vector3()
 let sampled=false
 function finish(job,mesh){
  if(pending!==job)return
  install(job.layer,mesh)
  job.layer.center=job.center
  job.layer.mesh.visible=!wide
  pending=null
 }
 function cancel(){
  if(worker)worker.terminate()
  worker=null
  pending=null
 }
 function reset(position){
  sampled=false
  velocity.set(0,0,0)
  if(pending && pending.center.distanceTo(position)>pending.layer.step*40)cancel()
  for(const layer of layers){
   if(layer.center && layer.center.distanceTo(position)>layer.step*40){
    layer.center=null
    layer.mesh.visible=false
   }
  }
 }
 function update(position,overview,dt){
  wide=overview
  for(const layer of layers)layer.mesh.visible=!wide && !!layer.center
  if(sampled && dt>0){
   ahead.subVectors(position,last).multiplyScalar(1/dt)
   velocity.lerp(ahead,1-Math.exp(-dt/.25))
  }
  last.copy(position)
  sampled=true
  if(pending)return
  const layer=layers.find(l=>!l.center) || layers.find(l=>l.center.distanceTo(position)>l.step*40)
  if(!layer)return
  // Aim up to a second along actual travel, capped inside the fine patch.
  const center=ahead.copy(velocity).clampLength(0,layer.step*20).add(position).clone()
  const job={layer,center}
  pending=job
  const coords=center.toArray()
  if(useWorker){
   if(!worker)worker=new Worker('oak-relief.js?v=51')
   worker.onmessage=e=>finish(job,e.data.mesh)
   worker.onerror=()=>{
    if(pending!==job)return
    cancel()
    useWorker=false
   }
   worker.postMessage({center:coords,step:layer.step,level:layer.level})
  }else finish(job,oakRelief(OakSurface,coords,layer.step,layer.level))
 }
 return {update,reset}
}
if(typeof module!=='undefined')module.exports={createBarkStream}

// Batch the summit limbs, leaf shoots and folded oak leaves into one draw.
function terminalCrown(T,material){
 const V=T.Vector3,up=new V(0,1,0),pos=[],color=[],faces=[]
 const wood=[.245,.135,.071]
 let seed=381
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function vertex(p,tint){
  pos.push(p.x,p.y,p.z)
  color.push(...tint)
 }
 function stem(points,radii,n){
  for(let i=0;i<points.length;i++){
   const axis=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize()
   const right=axis.clone().cross(up).normalize(),normal=right.clone().cross(axis)
   const base=pos.length/3
   for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,r=radii[i]
    vertex(points[i].clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(normal,r*Math.sin(a)),wood)
    const b=base+k,c=base+(k+1)%n
    if(i)faces.push(b-n,b,c,c,c-n,b-n)
   }
  }
 }
 function leaf(p,a,clearance){
  const pitch=(-72+90*(random()+random())*.5)*Math.PI/180
  const d=new V(Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch))
  const side=new V(Math.cos(a),0,-Math.sin(a)).applyAxisAngle(d,(random()-.5)*1.32)
  const length=oakLeafMin+random()*(oakLeafMax-oakLeafMin),green=.2+random()*.24
  // Leave room for the beetle on the bark even where shoots cross the fork.
  for(const t of [0,.5,1]){
   const q=p.clone().addScaledVector(d,length*t)
   if(clearance(q.x,q.y,q.z)<2.3)return
  }
  const widths=[0,.08,.06,.15,.11,.2,.135,.22,.16,.2,.12,.14,.08,0]
  widths.forEach((width,j)=>{
   const t=j/(widths.length-1),rib=p.clone().addScaledVector(d,length*t)
   rib.y+=length*.12*Math.sin(Math.PI*t)
   for(let k=-1;k<=1;k++){
    const v=rib.clone().addScaledVector(side,k*width*length)
    v.y-=Math.abs(k)*width*length*.29
    const b=pos.length/3
    vertex(v,[green*(k?.43:.65),green*(k?1:1.16),green*.13])
    if(j&&k>-1)faces.push(b-4,b-1,b,b-4,b,b-3)
   }
  })
 }
 for(const arm of OakSurface.crown){
  const points=arm.map(p=>new V(...p))
  stem(points,arm.map(p=>p[3]),12)
  for(let i=1;i<points.length;i++){
   const axis=points[i].clone().sub(points[i-1]).normalize()
   const bearing=Math.atan2(axis.x,axis.z)
   for(const sign of [-1,1]){
    const a=bearing+sign*(.65+random()*.9)
    const d=new V(Math.sin(a),.36+random(),Math.cos(a)).normalize()
    const start=points[i],len=10+random()*11
    const mid=start.clone().addScaledVector(d,len*.55)
    mid.y-=1.3
    const end=start.clone().addScaledVector(d,len)
    stem([start,mid,end],[.52,.29,.055],6)
    const clearance=OakSurface.field(mid.x,mid.y,mid.z,22)
    for(let j=0;j<52;j++){
     const p=mid.clone().lerp(end,1-(1-(j+.5)/52)**1.45)
     leaf(p,a+(j%2?1:-1)*(.7+random()*1.2),clearance)
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.setIndex(faces)
 g.computeVertexNormals()
 return new T.Mesh(g,material)
}

// Shared mature sprays have one detailed mesh and six atlas-backed alternatives.
// Instance lists change only when the camera crosses a distance or angle boundary.
function installOakLeaves(T,scene,drawSunShadow){
 const {pos,tris,palette,instances}=oakFoliage
 const atlas=new T.TextureLoader().load(oakCardImage,castShade)
 atlas.colorSpace=T.SRGBColorSpace
 atlas.anisotropy=4
 const cards=new T.MeshLambertMaterial({map:atlas,alphaTest:.32,side:T.DoubleSide})
 const leaves=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 const breeze={value:0},gale={value:0}
 for(const material of [cards,leaves])material.onBeforeCompile=shader=>{
  shader.uniforms.oakTime=breeze
  shader.uniforms.oakWind=gale
  shader.vertexShader='uniform float oakTime, oakWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 origin=instanceMatrix[3].xyz;
   float gust=sin(oakTime*1.15+dot(origin.xz,vec2(.011,.005)))+.35*sin(oakTime*2.1+origin.z*.013);
   transformed.x+=gust*length(position)*(.012+.042*smoothstep(180.,1880.,origin.y));
   // Wind tosses the outer, higher sprays the most.
   float exposed=.25+.75*max(smoothstep(250.,900.,length(origin.xz)),smoothstep(900.,1800.,origin.y));
   float toss=sin(oakTime*4.3+dot(origin,vec3(.023,.017,.019)))+.5*sin(oakTime*7.7+origin.x*.05);
   transformed.xy+=vec2(1.,.6)*toss*oakWind*exposed*length(position)*.075;
  `)
 }
 function makeBatch(geometry,material){
  const mesh=new T.InstancedMesh(geometry,material,instances.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count=0
  mesh.castShadow=mesh.receiveShadow=true
  // A batch's contents move between LODs. The shader draws just its active prefix.
  mesh.frustumCulled=false
  scene.add(mesh)
  return mesh
 }
 const positions=[],colors=[]
 for(const [a,b,c,tint] of tris){
  for(const vertex of [a,b,c]){
   positions.push(...pos[vertex])
   colors.push(...palette[tint])
  }
 }
 const detailed=new T.BufferGeometry()
 detailed.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 detailed.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 detailed.computeVertexNormals()
 const batches=[makeBatch(detailed,leaves)]
 const axes=[[2,1,0],[0,2,1],[0,1,2]]
 for(const medium of [true,false]){
  axes.forEach(([u,v,d],axis)=>{
   const vertices=[],uv=[],index=[]
   const first=medium?0:10,end=medium?10:11
   for(let g=first;g<end;g++){
    const [x,y,w,h,depth]=oakCards[axis][g]
    const base=vertices.length/3
    for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
     const p=[0,0,0]
     p[u]=x+s*w;p[v]=y+t*h;p[d]=depth
     vertices.push(...p)
     uv.push((g+(2.5+155*s)/160)/11,1-(axis+(157.5-155*t)/160)/3)
    }
    index.push(base,base+1,base+2,base,base+2,base+3)
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setIndex(index);geo.computeVertexNormals()
   batches.push(makeBatch(geo,cards))
  })
 }
 const sprays=instances.map(([x,y,z,yaw])=>({
  x,y,z,cos:Math.cos(yaw),sin:Math.sin(yaw),batch:-1,
  matrix:new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z)
 }))
 // The visible cards change with the camera, but the sun shadow must not.
 // Draw the cached sun shadow from the overhead cards instead, once their
 // cutout texture has loaded, then discard this temporary copy.
 function castShade(){
  const shade=new T.InstancedMesh(batches[2].geometry,cards,sprays.length)
  sprays.forEach((s,i)=>shade.setMatrixAt(i,s.matrix))
  shade.castShadow=true
  shade.frustumCulled=false
  for(const mesh of batches)mesh.castShadow=false
  scene.add(shade)
  drawSunShadow()
  scene.remove(shade)
  shade.dispose()
  for(const mesh of batches)mesh.castShadow=true
 }
 const last=new T.Vector3(Infinity,Infinity,Infinity)
 return (camera,time,wind=0)=>{
  breeze.value=time;gale.value=wind
  if(camera.distanceToSquared(last)<1)return
  last.copy(camera)
  let changed=false
  for(const s of sprays){
   const dx=camera.x-s.x,dy=camera.y-s.y,dz=camera.z-s.z
   const distance=dx*dx+dy*dy+dz*dz
   const near=s.batch===0?115:95
   const mid=s.batch>=1&&s.batch<=3?435:390
   let batch=0
   if(distance>near*near){
    const x=Math.abs(dx*s.cos-dz*s.sin),y=Math.abs(dy),z=Math.abs(dx*s.sin+dz*s.cos)
    let axis=x>y&&x>z?0:y>z?1:2
    if(s.batch>0){
     const old=(s.batch-1)%3
     if([x,y,z][old]*1.18>=Math.max(x,y,z))axis=old
    }
    batch=(distance<mid*mid?1:4)+axis
   }
   if(batch!==s.batch){s.batch=batch;changed=true}
  }
  if(!changed)return
  batches.forEach(mesh=>mesh.count=0)
  for(const s of sprays){
   const mesh=batches[s.batch]
   mesh.setMatrixAt(mesh.count++,s.matrix)
  }
  for(const mesh of batches){
   mesh.visible=mesh.count>0
   mesh.instanceMatrix.needsUpdate=true
  }
 }
}

// The meadow uses real blades around the playable oak and a filtered ground
// texture beyond it. Distant oak cards face the clearing.
function createMeadow(T,scene,floor,shadeTexture){
 let seed=17411
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=256
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#809245';ctx.fillRect(0,0,256,256)
 for(let i=0;i<19000;i++){
  const x=random()*256,y=random()*256
  const tone=Math.floor(35*random())
  ctx.strokeStyle='rgb('+(92+tone)+','+(119+tone)+','+(49+tone*.5)+')'
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*3-1,y-2-random()*4);ctx.stroke()
 }
 const turf=new T.CanvasTexture(canvas)
 turf.wrapS=turf.wrapT=T.RepeatWrapping
 turf.colorSpace=T.SRGBColorSpace
 turf.repeat.set(550,550)
 floor.material.color.setHex(0xffffff)
 floor.material.map=turf
 floor.material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 meadowPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n meadowPoint=position.xy;')
  shader.fragmentShader='varying vec2 meadowPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float patches=sin(meadowPoint.x*.006+sin(meadowPoint.y*.009))*sin(meadowPoint.y*.004)+.5*sin(dot(meadowPoint,vec2(.012,.016)));
   diffuseColor.rgb*=mix(vec3(.64,.78,.56),vec3(1.06,1.04,.79),smoothstep(-1.3,1.2,patches));
  `)
 }
 const positions=[],colors=[]
 for(let i=0;i<11500;i++){
  const a=random()*2*Math.PI,r=95+Math.pow(random(),1.8)*1350
  const x=Math.sin(a)*r,z=Math.cos(a)*r,h=(2+random()*9)*(r<320?.8:1)
  const tint=random()
  for(let j=0;j<6;j++){
   const theta=random()*2*Math.PI,c=Math.cos(theta),s=Math.sin(theta)
   const length=h*(.5+.7*random()),w=length*.055
   const bx=x+c*h*random()*.25,bz=z+s*h*random()*.25
   const mx=bx+c*length*.18,mz=bz+s*length*.18
   const tip=[bx+c*length*.55,-4+length,bz+s*length*.55]
   const left=[bx-s*w,-4,bz+c*w],right=[bx+s*w,-4,bz-c*w]
   const midL=[mx-s*w*.6,-4+length*.57,mz+c*w*.6],midR=[mx+s*w*.6,-4+length*.57,mz-c*w*.6]
   for(const point of [left,right,midL,right,midR,midL,midL,midR,tip]){
    positions.push(...point)
    const light=.48+.52*(point[1]+4)/length
    colors.push((.10+.10*tint)*light,(.21+.11*tint)*light,(.031+.026*tint)*light)
   }
  }
 }
 const blades=new T.BufferGeometry()
 blades.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 blades.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 blades.computeVertexNormals()
 const grass=new T.Mesh(blades,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
 grass.receiveShadow=true
 scene.add(grass)
 const atlas=new T.TextureLoader().load(meadowOakImage)
 atlas.colorSpace=T.SRGBColorSpace
 const shadowMaterial=new T.MeshBasicMaterial({map:shadeTexture,transparent:true,depthWrite:false,opacity:.56})
 const unitPlane=new T.PlaneGeometry(1,1)
 for(let variant=0;variant<4;variant++){
  const shape=unitPlane.clone(),uv=shape.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+variant%2)/2,(uv.getY(i)+1-Math.floor(variant/2))/2)
  const material=new T.MeshBasicMaterial({map:atlas,alphaTest:.31,side:T.DoubleSide})
  for(let j=0;j<13;j++){
   const i=variant*13+j,a=i*2.4+random()*.18,r=3150+random()*5000
   const h=570+random()*670,x=Math.cos(a)*r,z=Math.sin(a)*r
   const card=new T.Mesh(shape,material)
   card.scale.set(h*(1.04+random()*.21),h,1);card.position.set(x,h/2-6,z)
   card.rotation.y=Math.atan2(-x,-z)
   scene.add(card)
   const shadow=new T.Mesh(unitPlane,shadowMaterial)
   shadow.rotation.x=-Math.PI/2
   shadow.scale.set(h*.94,h*.62,1);shadow.position.set(x-h*.12,-3.1,z+h*.11)
   scene.add(shadow)
  }
 }
}
