// Sub-millimetre bark for the climbing view: crumbly grains, hairline cracks
// and pale lichen crust. Shading only, so foot contact is unchanged.
const BarkDetail=(()=>{
 // Game units, 2.5 cm each. One tile covers 10 cm at about 0.1 mm per texel.
 const tile=4,size=1024
 // Bump depth, lichen cover, crack darkness and furrow contrast. Zero turns
 // each one off. Deep bumps smear into parallel wrinkles under slanting light,
 // so darkening carries most of the detail.
 const amount=[.5,1,.85,1]
 const clamp=v=>Math.max(0,Math.min(1,v))
 const smooth=t=>t*t*(3-2*t)
 const ramp=(a,b,v)=>smooth(clamp((v-a)/(b-a)))
 function table(count,seed){
  const values=new Float32Array(count)
  for(let i=0;i<count;i++){
   seed=seed*16807%2147483647
   values[i]=seed/2147483647
  }
  return values
 }
 // Both generators wrap at 0 and 1, so the tile has no seam.
 function noise(nx,ny,seed){
  const v=table(nx*ny,seed)
  return (x,y)=>{
   x*=nx;y*=ny
   const i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j)
   const l=(i%nx+nx)%nx,r=(l+1)%nx,t=(j%ny+ny)%ny*nx,d=(t+nx)%(nx*ny)
   return (1-b)*((1-a)*v[t+l]+a*v[t+r])+b*((1-a)*v[d+l]+a*v[d+r])
  }
 }
 // Leaves the nearest distance, the gap to the runner-up and a value per cell.
 const cell={near:0,edge:0,id:0}
 function cells(nx,ny,seed){
  const px=table(nx*ny,seed),py=table(nx*ny,seed+71),id=table(nx*ny,seed+977)
  return (x,y)=>{
   x*=nx;y*=ny
   const i=Math.floor(x),j=Math.floor(y)
   let first=9,second=9,k=0
   for(let q=j-1;q<=j+1;q++){
    const row=(q%ny+ny)%ny*nx
    for(let p=i-1;p<=i+1;p++){
     const c=row+(p%nx+nx)%nx
     const dx=p+.1+.8*px[c]-x,dy=q+.1+.8*py[c]-y,d=dx*dx+dy*dy
     if(d<first){second=first;first=d;k=c}
     else if(d<second)second=d
    }
   }
   cell.near=Math.sqrt(first)
   cell.edge=Math.sqrt(second)-cell.near
   cell.id=id[k]
  }
 }
 // RG: slope along u and v. B: height. A: lichen cover.
 function pixels(){
  const n=size,height=new Float32Array(n*n),data=new Uint8Array(n*n*4)
  const warpX=noise(11,13,11),warpY=noise(12,10,23),ragged=noise(47,43,37),rough=noise(151,139,59)
  const broad=noise(5,6,41),patch=noise(17,19,53),dust=noise(340,316,67),grit=noise(83,97,71),breaks=noise(9,8,83)
  // Wide, short cells give cross-cracks like those on a weathered ridge.
  const plates=cells(6,13,101),crumbs=cells(34,43,211),grains=cells(104,116,307)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const u=i/n,v=j/n,k=j*n+i
   const rag=ragged(u,v)-.5,nick=rough(u,v)-.5
   const x=u+.045*(warpX(u,v)-.5)+.016*rag+.007*nick,y=v+.04*(warpY(u,v)-.5)-.012*rag+.007*nick
   plates(x,y)
   const crack=(1-ramp(.01,.055,cell.edge))*ramp(.46,.62,breaks(u,v))
   crumbs(x,y)
   // Flakes step between uneven heights, with only some edges cut open.
   // A moat around every cell reads as leather.
   const open=ramp(.42,.62,ragged(v,u)),chip=cell.id
   const crumb=.15+.85*chip-.45*open*(1-ramp(.02,.14,cell.edge))
   grains(u+.006*rag+.004*nick,v+.006*rag-.004*nick)
   const fleck=cell.id,grain=ramp(.0,.3,cell.edge)*(.1+.9*fleck)
   const pits=1-ramp(.0,.16,Math.abs(grit(x,y)-.5)),rubble=.55*rough(x,y)+.45*dust(u,v)
   // Lichen follows whole crumbs, which leaves a ragged edge around each patch.
   const cover=.5*broad(u,v)+.5*patch(u,v)+.24*(chip-.5)+.16*(fleck-.5)
   const lichen=ramp(.52,.565,cover)*(1-crack)*ramp(.2,.42,.5*grain+.5*rubble)
   height[k]=.15*crumb+.13*grain+.4*rubble-.13*pits+.13*lichen+.1*broad(u,v)-.5*crack
   data[4*k+2]=Math.round(255*clamp(.42+.75*height[k]))
   data[4*k+3]=Math.round(255*lichen)
  }
  // A height of one is 1.5 mm. Slopes from -2 to 2 fill the byte range.
  const scale=.06*n/(2*tile)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=j*n+i,row=j*n
   const du=height[row+(i+1)%n]-height[row+(i+n-1)%n]
   const dv=height[(j+1)%n*n+i]-height[(j+n-1)%n*n+i]
   data[4*k]=Math.round(255*clamp(.5+du*scale/4))
   data[4*k+1]=Math.round(255*clamp(.5+dv*scale/4))
  }
  return data
 }
 function createTexture(T){
  const texture=new T.DataTexture(pixels(),size,size)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.anisotropy=8
  texture.needsUpdate=true
  return texture
 }
 const sampler=`
   uniform sampler2D crustTex;
   uniform vec4 crustAmount;
   // Returns the height gradient along p's axes. crust: height and lichen.
   vec3 barkCrust(vec3 p,vec3 w,out vec2 crust){
    vec4 a=texture2D(crustTex,p.zy),b=texture2D(crustTex,p.xz),c=texture2D(crustTex,p.xy);
    crust=a.ba*w.x+b.ba*w.y+c.ba*w.z;
    vec2 s=(a.rg-.5)*4.*w.x,t=(b.rg-.5)*4.*w.y,q=(c.rg-.5)*4.*w.z;
    return vec3(t.x+q.x,s.y+q.y,s.x+t.y);
   }
  `
 // Extends the climbing-mesh shader from oak-view.js, which supplies the wood and limb varyings.
 function install(shader,texture){
  shader.uniforms.crustTex={value:texture}
  shader.uniforms.crustAmount={value:amount}
  shader.fragmentShader=sampler+shader.fragmentShader.replace('#include <alphamap_fragment>',`
   vec3 crustWeights=pow(abs(woodN),vec3(10.));
   crustWeights/=max(.001,dot(crustWeights,vec3(1.)));
   vec2 crust,crustWide;
   vec3 crustSlope=barkCrust(woodP/${tile.toFixed(1)},crustWeights,crust);
   // A larger copy breaks up the repeat and adds centimetre-wide patches.
   crustSlope+=.4*barkCrust(woodP/13.7+.37,crustWeights,crustWide);
   // Follow the limb wherever one is clearly closest. Forks keep world axes.
   vec3 limbCrustWeights=pow(abs(woodN*limbAxes),vec3(10.));
   limbCrustWeights/=max(.001,dot(limbCrustWeights,vec3(1.)));
   vec2 limbCrust,limbWide;
   vec3 limbSlope=barkCrust(limbP.xyz/${tile.toFixed(1)},limbCrustWeights,limbCrust);
   limbSlope+=.4*barkCrust(limbP.xyz/13.7+.37,limbCrustWeights,limbWide);
   crustSlope=mix(crustSlope,limbAxes*limbSlope,limbP.w);
   crust=mix(crust,limbCrust,limbP.w);
   crustWide=mix(crustWide,limbWide,limbP.w);
   // Relief runs from about 0.5 in furrows to 1.8 on ridge tops.
   float furrow=1.-smoothstep(.55,1.25,limbA.w);
   float crest=smoothstep(1.3,1.7,limbA.w);
   float exposed=smoothstep(.95,1.5,limbA.w+.25*(crust.x-.7));
   float lichen=clamp(crust.y*(.75+.6*crustWide.y)+.12*crustWide.y,0.,1.)*mix(.04,1.,exposed)*crustAmount.y;
   float cavity=smoothstep(.45,.82,crust.x)*smoothstep(.2,.62,crustWide.x);
   diffuseColor.rgb*=mix(1.,.3+1.05*cavity,crustAmount.z);
   diffuseColor.rgb*=mix(1.,mix(1.,.2,furrow)*(1.+.35*crest),crustAmount.w);
   vec3 lichenColor=mix(vec3(.16,.18,.14),vec3(.72,.75,.66),smoothstep(.5,.85,crust.x));
   diffuseColor.rgb=mix(diffuseColor.rgb,lichenColor,lichen);
   #include <alphamap_fragment>
  `).replace('#include <metalnessmap_fragment>',`
   roughnessFactor=mix(roughnessFactor,1.,max(lichen,.6*(1.-cavity)));
   #include <metalnessmap_fragment>
  `).replace('#include <emissivemap_fragment>',`
   vec3 crustView=mat3(viewMatrix)*crustSlope;
   normal=normalize(normal-crustAmount.x*(crustView-normal*dot(crustView,normal)));
   #include <emissivemap_fragment>
  `)
 }
 return {amount,tile,sampler,pixels,size,createTexture,install}
})()
if(typeof module!=='undefined')module.exports=BarkDetail
