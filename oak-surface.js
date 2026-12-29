// One unit is 2.5 cm. Shared by the worker, collision solver and tests.
const OakSurface = (() => {
  const clamp = value => Math.max(0, Math.min(1, value))
  const smooth = t => t * t * (3 - 2 * t)
  function hash(x, y) {
    let bits = Math.imul(x, 374761393) + Math.imul(y, 668265263)
    bits = Math.imul(bits ^ (bits >>> 13), 1274126177)
    return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296
  }
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(x - i), v = smooth(y - j)
    return (1-v) * ((1-u)*hash(i,j) + u*hash(i+1,j))
         + v * ((1-u)*hash(i,j+1) + u*hash(i+1,j+1))
  }
  // Distance to a boundary between two neighboring bark plates.
  function plate(x, z) {
    let first = Infinity, second = Infinity
    for (let i = Math.floor(x)-1; i <= Math.floor(x)+1; i++) {
      for (let j = Math.floor(z)-1; j <= Math.floor(z)+1; j++) {
        const dx = x - i - .16 - .68 * hash(i, j)
        const dz = z - j - .16 - .68 * hash(j+113, i)
        const d = dx*dx + dz*dz
        if (d < first) {
          second = first
          first = d
        } else if (d < second) second = d
      }
    }
    return Math.sqrt(second) - Math.sqrt(first)
  }
  // Seamless fine grain for close views, generated locally for offline play.
  function createGrain(T) {
    const size = 1024
    const data = new Uint8Array(size*size*4)
    function tile(u,v,width,height) {
      const x = u*width, y = v*height
      const i = Math.floor(x), j = Math.floor(y)
      const a = smooth(x-i), b = smooth(y-j)
      const left = i%width, right = (i+1)%width
      const top = j%height, bottom = (j+1)%height
      return (1-b)*((1-a)*hash(left,top)+a*hash(right,top))
           + b*((1-a)*hash(left,bottom)+a*hash(right,bottom))
    }
    for(let j=0; j<size; j++) {
      for(let i=0; i<size; i++) {
        const u = i/size, v = j/size
        const fiber = u + .027*tile(u,v,9,7) + .006*tile(u,v,46,25)
        const flake = tile(fiber,v,30,6)
        const split = Math.abs(tile(fiber,v,42,9)-.5)
        const streak = tile(fiber,v,125,22)
        const speckle = tile(fiber,v,340,166)
        const cuts = Math.max(0,1-split*22) * smooth(flake)
        const splitFiber = Math.abs(tile(fiber,v,83,12)-.5)
        const sliver = Math.max(0,1-splitFiber*12) * smooth(1-flake)
        const value = clamp(.085 + .22*flake + .38*streak + .35*speckle
          + .34*hash(i,j) - .73*cuts - .68*sliver)
        const index = 4*(j*size+i)
        // Separate the fine albedo from softly bevelled, elongated fissures.
        const vein = fiber + .022*tile(fiber,v,17,9)
        const crack = Math.abs(tile(vein,v,16,6)-.5)
        const ridge = smooth(clamp(crack*9))
        data[index] = Math.round(255*value)
        data[index+1] = Math.round(255*(.6*ridge+.28*flake+.12*streak))
        data[index+2] = Math.round(255*tile(u,v,8,6))
        data[index+3] = 255
      }
    }
    const texture = new T.DataTexture(data,size,size)
    texture.generateMipmaps = true
    texture.magFilter = T.LinearFilter
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.needsUpdate = true
    return texture
  }
  const paths=(typeof module==='undefined'?oakPaths:require('./assets/oak-paths.js')).map(path=>path.map(p=>p.map(v=>v*40)))
  // Grow the terminal fork from the exported leader, even after a Blender re-export.
  const crown=[]
  const leader=paths[0], tip=leader.at(-1), below=leader.at(-2)
  for(let i=0;i<8;i++){
    const t=i<3?0:(i-2)*.145
    const [x,y,z]=tip.map((v,k)=>v+(below[k]-v)*t)
    const a=Math.PI+i*2.094+(i<3?0:i*.71)
    const reach=i<3?42+hash(i,5)*22:82+hash(i,6)*52
    const rise=i<3?10+hash(i,7)*18:22+hash(i,8)*30
    const bend=(hash(i,9)-.5)*.85
    const arm=[]
    for(let j=0;j<=8;j++){
      const u=j/8, angle=a+bend*u+.09*Math.sin(u*6+i)*u
      const h=rise*u*u+1.6*Math.sin(u*6)
      arm.push([x+Math.sin(angle)*reach*u,y+h,z+Math.cos(angle)*reach*u,
                (i<3?5.6:6.7)*(1-u)+.65])
    }
    crown.push(arm)
  }
  paths.push(...crown)
  // Smooth unions of tapered capsules allow traversal through branch junctions.
  const segments=[]
  for(const path of paths){
    const start=path[0],end=path.at(-1)
    const axis=end.slice(0,3).map((v,k)=>v-start[k])
    const length=Math.hypot(...axis)
    const [ax,ay,az]=axis.map(v=>v/length)
    // A stable radial frame keeps the same seam along each limb.
    const side=Math.abs(ay)<.9?[az,0,-ax]:[0,-az,ay]
    const norm=Math.hypot(...side)
    const [sx,sy,sz]=side.map(v=>v/norm)
    const tx=ay*sz-az*sy,ty=az*sx-ax*sz,tz=ax*sy-ay*sx
    const wraps=2*Math.max(1,Math.round(path[Math.floor(path.length*.5)][3]*Math.PI/16))
    let along=hash(segments.length,32)*16
    const frame={sx,sy,sz,tx,ty,tz,wraps}
    let side3=[sx,sy,sz]
    for(let i=1;i<path.length;i++){
      const [x,y,z,r]=path[i-1], [u,v,w,s]=path[i]
      const a=u-x,b=v-y,c=w-z,len=Math.hypot(a,b,c)
      if(len<1e-8)continue
      // Carry the side direction along the curve so fine texture does not shear.
      const lean=(side3[0]*a+side3[1]*b+side3[2]*c)/(len*len)
      side3=[side3[0]-lean*a,side3[1]-lean*b,side3[2]-lean*c]
      const width=Math.hypot(...side3)
      side3=side3.map(v=>v/width)
      segments.push({x,y,z,r,a,b,c,inv:1/(len*len),dr:s-r,len,along,frame,side:side3})
      along+=len
    }
  }
  function distance(seg,x,y,z){
    const a=x-seg.x,b=y-seg.y,c=z-seg.z
    const t=clamp((a*seg.a+b*seg.b+c*seg.c)*seg.inv)
    return Math.sqrt((a-t*seg.a)**2+(b-t*seg.b)**2+(c-t*seg.c)**2)-seg.r-seg.dr*t
  }
  function field(x,y,z,range=10){
    const nearby=segments.filter(s=>distance(s,x,y,z)<range+9)
    const wood=(x,y,z)=>{
      let d=1e5
      for(const s of nearby){
        const b=distance(s,x,y,z), k=5
        const h=Math.max(k-Math.abs(d-b),0)
        d=Math.min(d,b)-h*h/(4*k)
      }
      return d
    }
    const near=hollow&&Math.hypot(x-hollow.p.x,y-hollow.p.y,z-hollow.p.z)<hollow.radius+range*1.8
    const sample=near?(x,y,z)=>hollow.carve(x,y,z,wood(x,y,z)):wood
    sample.nearby=nearby
    // Inside the trunk the distance ignores the chamber, and it changes faster
    // across the blended rim. Scans must take shorter steps near the hollow.
    sample.clear=(x,y,z,d)=>{
      d=Math.abs(d)
      if(!near)return d*.78
      const away=Math.hypot(x-hollow.p.x,y-hollow.p.y,z-hollow.p.z)-hollow.radius
      return Math.min(d*.78,Math.max(away,Math.min(4,d)*.5))
    }
    return sample
  }
  // The baked hollow, bent onto the trunk once the frames below exist.
  let hollow=null
  // Sample on the smooth wood, before displacement. Otherwise steep walls
  // feed back into the noise coordinates and shift a crack under a planted foot.
  const atlas=typeof module==='undefined'?{oakHeight,oakBarkColor,oakBarkDetail}:require('./assets/oak-height.js')
  const {oakHeight:scannedHeights,oakBarkColor:barkColor,oakBarkDetail:barkDetail}=atlas
  const size=224,tileWidth=16
  // Remove single-texel spikes before displacing the mesh. Wrap each source
  // independently so the filter is continuous across the cylindrical UV seam.
  const heights=new Uint8Array(scannedHeights.length)
  const horizontal=new Float32Array(size*size)
  for(let start=0;start<heights.length;start+=size*size){
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const row=start+y*size
      horizontal[y*size+x]=(scannedHeights[row+(x+size-1)%size]+2*scannedHeights[row+x]+scannedHeights[row+(x+1)%size])/4
    }
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      heights[start+y*size+x]=Math.round((horizontal[((y+size-1)%size)*size+x]+2*horizontal[y*size+x]+horizontal[((y+1)%size)*size+x])/4)
    }
  }
  // Estimate how much of the sky nearby ridges block, using eight wrapped
  // directions at bark-grain and plate scales. Compute once per tile.
  const barkOcclusion=new Uint8Array(heights.length)
  const directions=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]
  const ranges=[2,5,12]
  for(let start=0;start<heights.length;start+=size*size){
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=start+y*size+x
      let blocked=0
      for(const [dx,dy] of directions){
        let horizon=0
        const directionLength=Math.hypot(dx,dy)
        for(const r of ranges){
          const u=(x+dx*r+size)%size,v=(y+dy*r+size)%size
          const rise=(heights[start+v*size+u]-heights[i])*.83/255
          horizon=Math.max(horizon,rise/(r*directionLength*tileWidth/size))
        }
        blocked+=horizon*horizon/(1+horizon*horizon)
      }
      barkOcclusion[i]=Math.round(255*(1-.7*blocked/directions.length))
    }
  }
  function layerMix(x,y,z){
    const elevation=y/40+.55*Math.sin(.013*x+.009*z)+.3*Math.sin(.007*z-.004*x)
    return smooth(clamp((elevation-7.5)/5))+smooth(clamp((elevation-32.5)/5))
  }
  function sampleTile(data,x,y,channels=1,channel=0,layer=0){
    channel+=layer*size*size*channels
    x=x*224-.5
    y=y*224-.5
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
    const col=i-size*Math.floor(i/size),next=(col+1)%size
    const row=(j-size*Math.floor(j/size))*size,below=(row+size)%(size*size)
    return ((1-b)*((1-a)*data[(row+col)*channels+channel]+a*data[(row+next)*channels+channel])
           +b*((1-a)*data[(below+col)*channels+channel]+a*data[(below+next)*channels+channel]))/255
  }
  // Spread widens and deepens the main grooves for coarse meshes, which would otherwise
  // bridge them and show through the finer bark above.
  function grain(x,y,z,nearby,material,spread=0){
    const height=barkGrain(x,y,z,nearby,material,spread)
    return hollow?hollow.relief(x,y,z,height):height
  }
  function barkGrain(x,y,z,nearby,material,spread){
    // Adjacent tapered segments can tie well away from their common endpoint.
    // Include both projections there so a small step cannot switch UVs abruptly.
    const blendWidth=3.5
    let nearest=Infinity
    for(const s of nearby)nearest=Math.min(nearest,distance(s,x,y,z))
    if(!Number.isFinite(nearest))return .18
    let total=0,height=0
    for(const s of nearby){
      const dx=x-s.x,dy=y-s.y,dz=z-s.z
      const t=clamp((dx*s.a+dy*s.b+dz*s.c)*s.inv)
      const d=Math.sqrt((dx-t*s.a)**2+(dy-t*s.b)**2+(dz-t*s.c)**2)-s.r-s.dr*t
      if(d>=nearest+blendWidth)continue
      const weight=1-smooth(clamp((d-nearest)/blendWidth))
      total+=weight
      height+=sampleLimb(s,t,x,y,z,weight,material,spread)
    }
    height/=total
    if(material)for(let k=0;k<material.length;k++)material[k]/=total
    // Broader substrate variation and narrow cracks sit beneath the scanned relief.
    const wide=noise(x*.12+z*.08,y*.11+z*.15)
    const fine=noise(x*4+z*3,y*4)
    return .065+height+.15*wide+.025*fine
  }
  // The main grooves are walls to climb around: depth in game units of 25 mm,
  // floor and side widths in phase, and half the length of each opening. The
  // sides are steeper than a beetle can cross, so it has to find an opening.
  const GROOVE={depth:1.8,floor:.14,wall:.18,gap:.56}
  // Plate shape in the same units: crack width as a share of plate length,
  // crack depth, height step and end lift.
  const PLATE={crack:.05,depth:.46,step:.26,tilt:.2,splits:.85,level:.75}
  function sampleLimb(s,t,x,y,z,weight,material,spread){
    const dx=x-s.x-t*s.a,dy=y-s.y-t*s.b,dz=z-s.z-t*s.c
    const {sx,sy,sz,tx,ty,tz,wraps}=s.frame
    const around=Math.atan2(dx*tx+dy*ty+dz*tz,dx*sx+dy*sy+dz*sz)/(2*Math.PI)
    const along=(s.along+t*s.len)/tileWidth
    const u=around*wraps+.052*Math.sin(along*1.7)
    const v=along+.07*Math.sin(around*2*Math.PI+along*.9)
    // A limb keeps its ridge count as it tapers. Where that squeezes ridges
    // below their usual width, make them shallower instead of spiky.
    const radius=s.r+s.dr*t
    const fade=smooth(clamp(radius/4))*clamp(2*Math.PI*radius/(wraps*tileWidth)/.8)
    const mix=layerMix(x,y,z),lower=Math.floor(mix),fraction=mix-lower
    const across=u+.16*Math.sin(.031*y+.043*z)+.08*Math.sin(.052*x-.023*y)
    const lengthwise=v+.16*Math.sin(.042*x+.034*z)
    function texture(data,channels,channel){
      const base=sampleTile(data,across,lengthwise,channels,channel,lower)
      if(!fraction)return base
      return base+(sampleTile(data,across,lengthwise,channels,channel,lower+1)-base)*fraction
    }
    if(material){
      for(let k=0;k<3;k++)material[k]+=weight*texture(barkColor,3,k)
      material[3]+=weight*texture(barkDetail,2,0)
      material[4]+=weight*texture(barkDetail,2,1)
    }
    // Two winding fissures share a bed, fork, then meet farther along the limb.
    const phase=2*Math.PI*u+.8*Math.sin(v*2)
    const fork=.95*smooth(clamp(1.5*Math.sin(v*2+.5)))
    const wall=Math.min(Math.abs(Math.sin(phase-fork)),Math.abs(Math.sin(phase+fork)))
    const shelf=smooth(clamp((wall-GROOVE.floor-spread)/GROOVE.wall))
    // Name the ridge between two gutters. A fork opens an extra ridge in the
    // middle. Every change of ridge falls in a gutter, where shelf is zero.
    const bandCount=2*wraps,turn=phase/Math.PI
    let band=Math.round(turn),half=fork
    // Every groove opens at its own height, once per fork. The opening falls
    // beside the forked ridge, which would otherwise be walled in.
    const groove=band-bandCount*Math.floor(band/bandCount)
    const opening=Math.PI*(.25+.5*hash(groove,71))
    const gap=GROOVE.gap-spread
    const crossing=smooth(clamp((Math.cos(v*2+.5-opening)-Math.cos(gap+.2))/(Math.cos(gap)-Math.cos(gap+.2))))
    const middle=Math.abs(phase-band*Math.PI)<fork
    if(!middle){band=Math.floor(turn);half=Math.PI/2-fork}
    const seed=band-bandCount*Math.floor(band/bandCount)+(middle?bandCount:0)
    const lateral=(phase-(band+(middle?0:.5))*Math.PI)/Math.max(.2,half)
    // Staggered cross-breaks cut each ridge into plates about 8 cm long.
    const jag=.09*(noise(x*1.1+z*.7,y*1.1+z*.5)-.5)
    const row=v*5+hash(seed,37)*3+.2*lateral+.17*Math.sin(v*9+seed)+jag
    const plate=Math.floor(row),end=row-plate,nearest=Math.round(row)
    const crack=1-smooth(clamp((Math.abs(row-nearest)-.012)/PLATE.crack))
    const breakDepth=PLATE.depth*(.45+.55*hash(seed,nearest))
    // Neighboring plates sit at different heights and lift at one end, like
    // loose shingles. Both offsets vanish inside the crack that parts them.
    const lift=PLATE.step*(hash(seed+61,plate)-.5)+PLATE.tilt*(end-.5)
    // Most plates also split lengthwise. The split closes before either end.
    const splitAt=.75*(hash(seed+17,plate)-.5)+.1*Math.sin(end*5+plate)+jag
    const across2=Math.abs(lateral-splitAt)*half*tileWidth/(2*Math.PI)
    const split=(1-smooth(clamp((across2-.04)/.2)))*smooth(clamp(Math.min(end,1-end)/.22))
      *(hash(seed+29,plate)<PLATE.splits?1:0)*smooth(clamp((half-.3)/.4))
    const cut=shelf*Math.max(crack*breakDepth,split*PLATE.depth*.8)
    // Level the scanned tops while keeping their gutters.
    const scan=texture(heights,1,0)
    const level=scan+PLATE.level*(smooth(clamp((scan-.12)/.5))*.82-scan)
    const relief=.83*level+.92-(GROOVE.depth+3*spread)*(1-shelf)*(1-crossing)+shelf*(1-crack)*lift-cut
    // Little sky light reaches the bottom of a crack.
    if(material)material[5]+=weight*texture(barkOcclusion,1,0)*(1-.75*fade*shelf*Math.max(crack,split))
    // Shading wants the full profile, so shallow bark keeps its dark furrows.
    if(material)material[6]+=weight*relief
    return weight*(.5+fade*(relief-.5))
  }
  // Coordinates on a straightened limb: side offset, distance along, other side
  // offset, then how clearly this limb is the closest. Crossing to another limb
  // is a jump, so that last value is zero there and shading falls back to world
  // axes. The limb axis and side direction follow, to turn slopes back again.
  function limbPoint(x,y,z,nearby,out){
    const blendWidth=3.5
    let nearest=Infinity,frame=null,other=Infinity
    for(const s of nearby){
      const d=distance(s,x,y,z)
      if(d<nearest){
        if(s.frame!==frame)other=nearest
        nearest=d
        frame=s.frame
      }else if(s.frame!==frame&&d<other)other=d
    }
    out.fill(0)
    if(!frame)return
    let total=0
    for(const s of nearby){
      if(s.frame!==frame)continue
      const d=distance(s,x,y,z)
      if(d>=nearest+blendWidth)continue
      const weight=1-smooth(clamp((d-nearest)/blendWidth))
      const dx=x-s.x,dy=y-s.y,dz=z-s.z
      const ax=s.a/s.len,ay=s.b/s.len,az=s.c/s.len,[sx,sy,sz]=s.side
      total+=weight
      out[0]+=weight*(dx*sx+dy*sy+dz*sz)
      out[1]+=weight*(s.along+dx*ax+dy*ay+dz*az)
      out[2]+=weight*(dx*(ay*sz-az*sy)+dy*(az*sx-ax*sz)+dz*(ax*sy-ay*sx))
      out[4]+=weight*ax;out[5]+=weight*ay;out[6]+=weight*az
      out[7]+=weight*sx;out[8]+=weight*sy;out[9]+=weight*sz
    }
    for(let k=0;k<10;k++)out[k]/=total
    out[3]=smooth(clamp((other-nearest)/blendWidth))
  }
  // Water seeps out below some of the forks along the trunk and runs down the
  // bark. Each seep is a wavy strip that starts where a bough leaves the trunk.
  const seeps=[]
  {
    const trunk=paths[0].slice(1),dist=(a,b)=>Math.hypot(...[0,1,2].map(k=>a[k]-b[k]))
    const parts=trunk.slice(1).map((b,i)=>[trunk[i],b])
    const near=p=>parts.reduce((best,[a,b])=>{
      const t=clamp([0,1,2].reduce((sum,k)=>sum+(p[k]-a[k])*(b[k]-a[k]),0)/dist(a,b)**2)
      const q=a.map((v,k)=>v+t*(b[k]-v)),d=dist(p,q)
      return d-q[3]<best.d-best.q[3]?{d,q}:best
    },{d:Infinity,q:[0,0,0,0]})
    const boughs=paths.slice(1).filter(path=>path.length===25&&near(path[0]).d<3)
    for(let i=0;i<boughs.length;i+=2){
      // Step out along the bough until it clears the trunk.
      const path=boughs[i],exit=path.find(p=>{const {d,q}=near(p);return d>q[3]})
      if(!exit)continue
      const {q}=near(exit),x=exit[0]-q[0],z=exit[2]-q[2],away=Math.hypot(x,z)
      const width=Math.min(8,.35*q[3])
      seeps.push({x:q[0],z:q[2],top:exit[1]-exit[3]+4,ax:x/away,az:z/away,length:46,width,reach:q[3]+30})
    }
  }
  function wet(x,y,z){
    let most=0
    for(const s of seeps){
      const down=(s.top-y)/s.length
      if(down<=0||down>=1)continue
      const dx=x-s.x,dz=z-s.z,out=dx*s.ax+dz*s.az
      if(out<0||out>s.reach)continue
      const aside=Math.abs(dx*s.az-dz*s.ax+1.6*Math.sin(y*.13))/(s.width*(1-.35*down))
      most=Math.max(most,(1-smooth(clamp((aside-.7)/.3)))*smooth(clamp(down*8))*smooth(clamp((1-down)*6)))
    }
    return most
  }
  function limbRadius(x,y,z,nearby){
    let nearest=Infinity,radius=0
    for(const s of nearby){
      const d=distance(s,x,y,z)
      if(d>=nearest)continue
      nearest=d
      const t=clamp(((x-s.x)*s.a+(y-s.y)*s.b+(z-s.z)*s.c)*s.inv)
      radius=s.r+s.dr*t
    }
    return radius
  }
  // Height of the meadow. The oak's roots carry on below it.
  const soil=-4
  function moss(x,y,z){
    return clamp((noise(x*.36+z*.27,y*.28)+.23*noise(x*5+z*3,y*4)-.77)*4)
  }
  function normal(p,field){
    const {x,y,z}=p,e=.06
    return new THREE.Vector3(field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,y-e,z),field(x,y,z+e)-field(x,y,z-e)).normalize()
  }
  // A transported tangent plane keeps the gait solver in its original local axes.
  class Frame{
    constructor(point,forward,facing){
      const V=THREE.Vector3
      this.p=point.clone()
      this.field=field(point.x,point.y,point.z,18)
      // With a given facing, drop straight along it so the beetle stays overhead.
      for(let i=0;i<(facing?9:5);i++){
        this.n=facing||normal(this.p,this.field)
        this.p.addScaledVector(this.n,-this.field(this.p.x,this.p.y,this.p.z))
      }
      this.r=forward.clone().cross(this.n)
      if(this.r.lengthSq()<1e-6)this.r.set(1,0,0).projectOnPlane(this.n)
      this.r.normalize()
      this.b=new V().crossVectors(this.r,this.n)
      this.q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.r,this.n,this.b))
      this.ground=(x,z)=>{
        const {p,r,b,n,field}=this
        const u=p.x+x*r.x+z*b.x,v=p.y+x*r.y+z*b.y,w=p.z+x*r.z+z*b.z
        let h=-field(u,v,w)
        h-=field(u+h*n.x,v+h*n.y,w+h*n.z)
        // The mesh raises bark along the local wood normal, which leans away
        // from this frame's normal on a curved limb. Find the wood point whose
        // raised bark lands on this vertical line, so feet meet what is drawn.
        let x0=u+h*n.x,y0=v+h*n.y,z0=w+h*n.z
        const e=.06
        for(let i=0;i<3;i++){
          const d=field(x0,y0,z0)
          let a=field(x0+e,y0,z0)-d,c=field(x0,y0+e,z0)-d,k=field(x0,y0,z0+e)-d
          const size=Math.hypot(a,c,k)||1
          a/=size;c/=size;k/=size
          const height=grain(x0,y0,z0,field.nearby)-d
          const qx=x0+height*a-u,qy=y0+height*c-v,qz=z0+height*k-w
          h=qx*n.x+qy*n.y+qz*n.z
          x0-=qx-h*n.x+d*a;y0-=qy-h*n.y+d*c;z0-=qz-h*n.z+d*k
        }
        return h
      }
      this.ground.unbounded=true
      this.ground.travelFactor=(x,z,dx,dz)=>{
        const ahead=.32
        const here=this.ground(x,z),next=this.ground(x+dx*ahead,z+dz*ahead)
        const slope=(next-here)/ahead
        const grip=1-smooth(clamp((slope-1.05)/1.45))
        // Stop at the soil on the way down. Every way back up stays open.
        const drop=ahead*(dx*this.r.y+dz*this.b.y)+(next-here)*this.n.y
        if(drop>=0)return grip
        const y=this.p.y+x*this.r.y+z*this.b.y+here*this.n.y+drop
        return grip*smooth(clamp((y-soil-1.8)/1.2))
      }
    }
    world(v){return v.clone().applyQuaternion(this.q).add(this.p)}
    local(v){return v.clone().sub(this.p).applyQuaternion(this.q.clone().invert())}
    // Average the wood under the whole stance. In a crease the nearest wall can
    // change in one step, so a single sample would flip the beetle over. Sample
    // down on the wood, since the space between two walls has no steady normal.
    facing(p){
      const foot=p.clone().addScaledVector(this.n,-this.field(p.x,p.y,p.z))
      const n=normal(foot,this.field).multiplyScalar(2)
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4
        const q=foot.clone().addScaledVector(this.r,1.3*Math.cos(a)).addScaledVector(this.b,1.3*Math.sin(a))
        n.add(normal(q,this.field))
      }
      return n.normalize().add(this.n).normalize()
    }
    // Refresh often enough that a tight crease turns the beetle in small steps.
    follow(w){
      return Math.hypot(w.p.x,w.p.z)>.3?this.advance(w):this
    }
    advance(w){
      const p=this.world(w.p),n=this.facing(p)
      const turn=new THREE.Quaternion().setFromUnitVectors(this.n,n)
      const next=new Frame(p,this.b.clone().negate().applyQuaternion(turn),n)
      const rotation=next.q.clone().invert().multiply(this.q)
      const move=v=>v.copy(next.local(this.world(v)))
      move(w.p)
      w.normal.applyQuaternion(rotation)
      w.q.premultiply(rotation)
      w.ground=next.ground
      for(const l of w.legs){
        move(l.foot)
        if(l.from){move(l.from);move(l.to)}
      }
      // A tilted frame can meet a crease wall higher up. Keep the belly clear of it.
      w.p.y=Math.max(w.p.y,next.ground(w.p.x,w.p.z)+w.height/2)
      w.solve()
      return next
    }
  }
  // Cut the Meshy hollow into the trunk. The coarse distance volume shapes the
  // wood the beetle walks on, and the fine one supplies the relief above it.
  function createHollow(shape){
    const V=THREE.Vector3,up=new V(0,1,0),trunk=paths[0],height=198
    const i=trunk.findIndex(p=>p[1]>=height),a=trunk[i-1],b=trunk[i]
    const [cx,,cz,r]=a.map((v,k)=>v+(height-a[1])/(b[1]-a[1])*(b[k]-v))
    const radial=rootCrest.p.clone().setY(0).normalize()
    const frame=new Frame(new V(cx,height,cz).addScaledVector(radial,r),up)
    const {p,r:right,n,b:down}=frame,wood=field(...p.toArray(),90)
    const [rx,rz]=shape.reach,low=shape.low,step=shape.step
    const read=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer)
    // Height of the bare trunk above the flat frame, on a two-unit lattice.
    const span=57,bend=new Float32Array(span*span)
    for(let j=0;j<span;j++)for(let i=0;i<span;i++){
      const x=2*i-56,z=2*j-56
      let h=0
      for(let k=0;k<6;k++)h-=wood(p.x+x*right.x+h*n.x+z*down.x,p.y+x*right.y+h*n.y+z*down.y,p.z+x*right.z+h*n.z+z*down.z)
      bend[j*span+i]=h
    }
    function trunkHeight(x,z){
      const u=Math.min(span-1.001,Math.max(0,x/2+28)),v=Math.min(span-1.001,Math.max(0,z/2+28))
      const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,k=j*span+i
      return (1-t)*((1-s)*bend[k]+s*bend[k+1])+t*((1-s)*bend[k+span]+s*bend[k+span+1])
    }
    function volume(data,[nx,ny,nz],cell,unit){
      return (x,y,z)=>{
        x=Math.min(nx-1.001,Math.max(0,(x-low[0])/cell))
        y=Math.min(ny-1.001,Math.max(0,(y-low[1])/cell))
        z=Math.min(nz-1.001,Math.max(0,(z-low[2])/cell))
        const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=x-i,t=y-j,u=z-k
        const q=(i*ny+j)*nz+k,w=nz,e=ny*nz
        return ((1-s)*((1-t)*((1-u)*data[q]+u*data[q+1])+t*((1-u)*data[q+w]+u*data[q+w+1]))
          +s*((1-t)*((1-u)*data[q+e]+u*data[q+e+1])+t*((1-u)*data[q+e+w]+u*data[q+e+w+1])))/unit
      }
    }
    const smoothWood=volume(read(shape.smooth,Int16Array),shape.coarse,2*step,4000)
    const fineWood=volume(read(shape.fine,Int8Array),shape.count,step,50)
    const q=[0,0,0]
    // Leaves patch coordinates in q and returns how fully the hollow replaces the oak.
    function locate(x,y,z){
      x-=p.x;y-=p.y;z-=p.z
      q[0]=x*right.x+y*right.y+z*right.z
      q[2]=x*down.x+y*down.y+z*down.z
      const reach=Math.hypot(q[0]/rx,q[2]/rz)
      if(reach>=1)return 0
      q[1]=x*n.x+y*n.y+z*n.z-trunkHeight(q[0],q[2])
      const deep=Math.min(q[1]-low[1],15-q[1])/2
      return deep<=0?0:smooth(clamp((1-reach)/.24))*smooth(clamp(deep))
    }
    return {frame,p,radius:56,reach:shape.reach,trunkHeight,
      carve(x,y,z,d){
        const w=locate(x,y,z)
        return w?d+w*(smoothWood(q[0],q[1],q[2])-d):d
      },
      relief(x,y,z,bark){
        const w=locate(x,y,z)
        if(!w)return bark
        const [a,b,c]=q,e=.3
        let gx=smoothWood(a+e,b,c)-smoothWood(a-e,b,c)
        let gy=smoothWood(a,b+e,c)-smoothWood(a,b-e,c)
        let gz=smoothWood(a,b,c+e)-smoothWood(a,b,c-e)
        const size=Math.hypot(gx,gy,gz)||1
        gx/=size;gy/=size;gz/=size
        // March along the wood normal to the detailed surface.
        let h=0
        for(let i=0;i<5;i++)h=Math.min(2.4,Math.max(-2.4,h-.8*fineWood(a+h*gx,b+h*gy,c+h*gz)))
        return bark+w*(h-bark)
      }}
  }
  // The first exposed root carries the start. It keeps its place when the
  // generator changes the trunk width.
  const startRoot=paths.find(path=>path.at(-1)[1]<0)
  function rootFrame([x,y,z,r]){
    return new Frame(new THREE.Vector3(x,y+r,z),new THREE.Vector3(-x,0,-z).normalize())
  }
  // Follow the root out from the trunk to where its top is 20 cm above the soil.
  function spawn(){
    const top=soil+8
    const i=startRoot.findIndex(([x,y,z,r],k)=>k&&y+r<=top)
    let point=startRoot.at(-2)
    if(i>0){
      const a=startRoot[i-1],b=startRoot[i]
      const t=clamp((a[1]+a[3]-top)/(a[1]+a[3]-b[1]-b[3]))
      point=a.map((v,k)=>v+t*(b[k]-v))
    }
    // Face the trunk, a touch aside, along the open line through the bark plates. Holding
    // W from here climbs well over a metre before the first groove wall. test-oak.cjs checks this after changes.
    const frame=rootFrame(point)
    return new Frame(frame.p,frame.b.clone().negate().applyAxisAngle(frame.n,5.5*Math.PI/180))
  }
  const base=typeof THREE==="undefined"?null:spawn()
  // Higher on the same root, where the scenery around the first climb sits.
  const rootCrest=base&&rootFrame(startRoot[startRoot.length===5?1:4])
  if(base)hollow=createHollow(typeof module==='undefined'?hollowShape:require('./assets/hollow-shape.js'))
  // The frame sits on the original wood. Its ground now follows the carved shape.
  if(hollow)hollow.frame.field=field(...hollow.p.toArray(),60)
  // Derive test locations from the exported curves, including the rounded tip.
  function checkpoints(){
    const V=THREE.Vector3,trunk=paths[0]
    const [x,y,z,r]=trunk[trunk.length-1]
    const stops=[{name:'Root',frame:base}]
    const branch=paths.find(path=>path.length===25||path.length===7)
    for(const [name,path,index] of [['Lower branch',branch,branch?.length===25?6:1],['Mid trunk',trunk,5],['Upper trunk',trunk,7]]){
      if(!path||!path[index+1])continue
      const a=path[index],b=path[index+1]
      const forward=new V(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
      const point=new V((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
      const out=path===trunk?new V(0,0,1):new V(0,1,0)
      point.addScaledVector(out.projectOnPlane(forward).normalize(),(a[3]+b[3])/2)
      stops.push({name,frame:new Frame(point,forward)})
    }
    stops.push({name:'Treetop',frame:new Frame(new V(x,y+r,z),new V(0,0,-1))})
    return stops
  }
  return {ground:base?.ground,base,hollow,rootCrest,soil,checkpoints,Frame,field,grain,limbPoint,moss,wet,seeps,limbRadius,normal,paths,crown,heights,barkColor,barkDetail,barkOcclusion,createGrain,noise}
})()
if(typeof module!=='undefined')module.exports=OakSurface
