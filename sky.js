// A clear blue summer sky with a few cumulus clouds drifting on the wind.
// Returns a function that moves the clouds to a given time in seconds and
// greys the sky over, from 0 for clear to 1 for rain.
function createSky(T,scene,sunDirection){
 // One tile holds four octaves of noise and repeats without a seam.
 const size=512,period=16,noise=new Float32Array(size*size)
 let seed=42
 const lattice=Float32Array.from({length:128*128},()=>(seed=seed*16807%2147483647)/2147483647)
 for(const [frequency,weight] of [[1,.54],[2,.26],[4,.13],[8,.07]]){
  const cells=period*frequency,shift=frequency*9
  const at=(i,j)=>lattice[(j%cells+shift)%128*128+(i%cells+shift)%128]
  for(let y=0;y<size;y++){
   const v=y/size*cells,j=Math.floor(v),b=(v-j)**2*(3-2*(v-j))
   for(let x=0;x<size;x++){
    const u=x/size*cells,i=Math.floor(u),a=(u-i)**2*(3-2*(u-i))
    noise[y*size+x]+=weight*((at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b)
   }
  }
 }
 const pixels=new Uint8Array(size*size*4)
 noise.forEach((value,i)=>pixels.fill(Math.round(255*value),i*4,i*4+4))
 const billows=new T.DataTexture(pixels,size,size)
 billows.wrapS=billows.wrapT=T.RepeatWrapping
 billows.minFilter=T.LinearMipmapLinearFilter
 billows.magFilter=T.LinearFilter
 billows.generateMipmaps=true
 billows.needsUpdate=true

 const drift={value:new T.Vector2()},gloom={value:0}
 const material=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  uniforms:{billows:{value:billows},drift,gloom,sun:{value:sunDirection}},
  // Always centred on the camera and exactly on the far plane.
  vertexShader:`varying vec3 ray;
   void main(){
    ray=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
   }`,
  fragmentShader:`varying vec3 ray;
   uniform sampler2D billows;uniform vec2 drift;uniform vec3 sun;uniform float gloom;
   float density(vec2 p){return texture2D(billows,p/16.).r;}
   void main(){
    vec3 d=normalize(ray);
    float toSun=dot(d,sun);
    // These colours are sRGB and become linear at the end.
    vec3 sky=mix(vec3(.60,.81,.96),vec3(.10,.40,.83),1.-exp(-3.2*max(d.y,0.)));
    sky+=exp((toSun-1.)*30.)*vec3(.16,.11,.04);
    vec2 p=d.xz/max(d.y,.025)*1.85+drift;
    float fine=(density(p*5.3+drift*.6)-.5)*.10;
    float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
    // Sample horizontal slices from the cloud tops down to their bases. The
    // grain shifts them per pixel, so low clouds do not break into stripes.
    for(int i=0;i<8;i++){
     float level=1.-(float(i)+grain)/8.;
     vec2 q=p+(p-drift)*.13*level;
     float value=density(q)+fine;
     float cutoff=.615+.09*(2.*level-1.)*(2.*level-1.);
     float opacity=clamp((value-cutoff)*6.,0.,.6)*smoothstep(.03,.16,d.y);
     float light=clamp(.55+level*.4+3.*(value-fine-density(q+vec2(.09,-.08))),0.,1.);
     sky=mix(sky,mix(vec3(.66,.75,.86),vec3(1.,.995,.98),light),opacity);
    }
    float glare=clamp(.38*exp((toSun-1.)*70.)+.8*exp((toSun-1.)*900.),0.,1.);
    sky=mix(sky,vec3(1.,.985,.90),glare);
    sky=mix(sky,vec3(1.,.995,.92),clamp((toSun-.99995)*50000.,0.,1.));
    // Rain cloud hides the blue and the sun, a little lighter toward the horizon.
    vec3 overcast=mix(vec3(.66,.69,.70),vec3(.51,.54,.56),clamp(d.y*1.4+(density(p*.6)-.5)*.6,0.,1.));
    sky=mix(sky,overcast,gloom);
    gl_FragColor=vec4(pow(clamp(sky,0.,1.),vec3(2.2)),1.);
    // A little dither hides banding in the smooth blue.
    gl_FragColor.rgb+=(grain-.5)/255.;
    #include <colorspace_fragment>
   }`
 })
 const dome=new T.Mesh(new T.SphereGeometry(100,48,32),material)
 dome.frustumCulled=false
 // Draw after the solid objects, so only visible sky pixels pay for clouds.
 dome.renderOrder=1
 scene.add(dome)
 return (time,dim=0)=>{
  drift.value.set(time*.016,time*.007)
  gloom.value=dim
 }
}
