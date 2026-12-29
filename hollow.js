// The Meshy hollow, bent onto the oak and faded into its bark. The matching
// climbing surface is carved in oak-surface.js. tools/bake_hollow.py makes both.
const OakHollow=(()=>{
 const {frame,reach,trunkHeight}=OakSurface.hollow
 // Shares of the patch radius: fully the model inside, fully oak outside.
 const solid=.76,clear=.95
 const toLocal=new THREE.Matrix4().compose(frame.p,frame.q,new THREE.Vector3(1,1,1)).invert()
 const size='vec2('+reach.map(v=>v.toFixed(1)).join()+')'
 // Both materials evaluate the same ragged edge, so neither leaves a gap.
 const cover=`
  uniform sampler2D crustTexEdge;
  float hollowCover(vec3 p){
   if(p.y<-38.||p.y>20.)return 0.;
   float rag=texture2D(crustTexEdge,p.xz/23.).b*.6+texture2D(crustTexEdge,p.xz/5.3).b*.4-.6;
   return 1.-smoothstep(${solid},${clear},length(p.xz/${size})+.22*rag);
  }
 `
 let edge=null
 // Removes the oak's own bark across the hollow. Under the model's rim it stays
 // as a slightly sunken backing, so a fold in the rim shows bark, not a gap.
 function openBark(shader){
  shader.uniforms.crustTexEdge={value:edge}
  shader.uniforms.hollowMatrix={value:toLocal}
  shader.vertexShader='uniform mat4 hollowMatrix;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 patchAt=(hollowMatrix*vec4(position,1.)).xyz;
   if(patchAt.y>-38.&&patchAt.y<20.)
    transformed-=normal*.35*(1.-smoothstep(.76,.88,length(patchAt.xz/${size})));
  `)
  shader.fragmentShader='uniform mat4 hollowMatrix;\n'+cover+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   vec3 patchAt=(hollowMatrix*vec4(woodP,1.)).xyz;
   if(length(patchAt.xz/${size})<.6&&hollowCover(patchAt)>.5)discard;
  `)
 }
 function create(T,scene,crust){
  edge=crust
  const read=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer)
  const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
  function build(part,place){
   const packed=read(part.position,Int16Array),position=new Float32Array(packed.length)
   for(let i=0;i<packed.length;i+=3)place(packed[i]/400,packed[i+1]/400,packed[i+2]/400,position,i)
   const geometry=new T.BufferGeometry()
   geometry.setAttribute('position',new T.BufferAttribute(position,3))
   geometry.setAttribute('uv',new T.BufferAttribute(read(part.uv,Uint16Array),2,true))
   geometry.setAttribute('openness',new T.BufferAttribute(read(part.ao,Uint8Array),1,true))
   geometry.setIndex(new T.BufferAttribute(read(part.index,Uint32Array),1))
   smoothNormals(T,geometry)
   return geometry
  }
  const bark=build(hollowModel.bark,(x,y,z,out,i)=>{
   y+=trunkHeight(x,z)
   // Settle the rim onto the exact bark the relief mesh draws.
   const keep=smooth((.87-Math.hypot(x/reach[0],z/reach[1]))/.2)
   if(keep<1)y+=(1-keep)*(frame.ground(x,z)-y)
   out[i]=x;out[i+1]=y;out[i+2]=z
  })
  const load=(source,srgb)=>{
   const texture=new T.TextureLoader().load(source)
   if(srgb)texture.colorSpace=T.SRGBColorSpace
   texture.anisotropy=8
   return texture
  }
  const map=load(hollowModel.map,true),normalMap=load(hollowModel.normal)
  const wood=new T.MeshStandardMaterial({map,normalMap,roughness:.95,transparent:true,side:T.DoubleSide,forceSinglePass:true})
  wood.onBeforeCompile=shader=>{
   shader.uniforms.crustTexEdge=shader.uniforms.crustTex={value:crust}
   shader.uniforms.crustAmount={value:BarkDetail.amount}
   const vary='varying vec3 patchP,patchN;\nvarying float skyOpen;\n'
   shader.vertexShader='attribute float openness;\n'+vary+shader.vertexShader.replace('#include <project_vertex>',`
    #include <project_vertex>
    patchP=position;patchN=normal;skyOpen=openness;
    // The rim lies on the oak's bark. Draw it a hair nearer so the fade wins.
    float rim=smoothstep(.70,.80,length(position.xz/${size}));
    vec4 nearer=projectionMatrix*vec4(mvPosition.xyz*(1.-.12*rim/max(1.,length(mvPosition.xyz))),1.);
    gl_Position.z=nearer.z/nearer.w*gl_Position.w;
   `)
   shader.fragmentShader=vary+cover+BarkDetail.sampler+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float hold=hollowCover(patchP);
    if(hold<.01)discard;
    // Opaque by the point where the oak's bark sinks away beneath.
    diffuseColor.a=smoothstep(0.,.5,hold);
    vec3 crustWeights=pow(abs(normalize(patchN)),vec3(6.));
    crustWeights/=dot(crustWeights,vec3(1.));
    vec2 crust,crustWide;
    vec3 crustSlope=barkCrust(patchP/${BarkDetail.tile.toFixed(1)},crustWeights,crust);
    crustSlope+=.4*barkCrust(patchP/13.7+.37,crustWeights,crustWide);
    float cavity=smoothstep(.45,.82,crust.x)*smoothstep(.2,.62,crustWide.x);
    diffuseColor.rgb*=mix(1.,.55+.7*cavity,crustAmount.z);
    // Lean toward the grey of the surrounding bark near the rim.
    float outer=smoothstep(.5,.9,length(patchP.xz/${size}));
    float grey=dot(diffuseColor.rgb,vec3(.3,.59,.11));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey)*vec3(1.,1.02,.94),.2+.75*outer);
    diffuseColor.rgb*=1.+.25*outer;
    diffuseColor.rgb*=mix(1.9,1.,skyOpen);
   `).replace('#include <emissivemap_fragment>',`
    vec3 crustView=normalMatrix*crustSlope;
    normal=normalize(normal-.6*crustAmount.x*(crustView-normal*dot(crustView,normal)));
    #include <emissivemap_fragment>
   `).replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    // Keep a little bounce light so the chamber walls stay readable.
    reflectedLight.indirectDiffuse*=mix(.75,1.,skyOpen);
    // The fill lights cast no shadow, so keep them out of the chamber.
    float lit=mix(.12,1.,smoothstep(.05,.45,skyOpen));
    reflectedLight.directDiffuse*=lit;reflectedLight.directSpecular*=lit;
   `)
   shader.fragmentShader='uniform mat3 normalMatrix;\n'+shader.fragmentShader.replace('uniform mat3 normalMatrix;\n','')
  }
  const mesh=new T.Mesh(bark,wood)
  mesh.position.copy(frame.p);mesh.quaternion.copy(frame.q)
  mesh.castShadow=mesh.receiveShadow=true
  scene.add(mesh)
  return mesh
 }
 // Vertices split along texture seams still share a position. Average across them.
 function smoothNormals(T,geometry){
  geometry.computeVertexNormals()
  const p=geometry.attributes.position.array,n=geometry.attributes.normal.array,sums=new Map()
  const keys=[]
  for(let i=0;i<p.length;i+=3){
   const key=p[i]+','+p[i+1]+','+p[i+2]
   keys.push(key)
   const sum=sums.get(key)
   if(sum){sum[0]+=n[i];sum[1]+=n[i+1];sum[2]+=n[i+2]}
   else sums.set(key,[n[i],n[i+1],n[i+2]])
  }
  keys.forEach((key,i)=>{
   const [x,y,z]=sums.get(key),size=Math.hypot(x,y,z)||1
   n[3*i]=x/size;n[3*i+1]=y/size;n[3*i+2]=z/size
  })
 }
 return {create,openBark}
})()
