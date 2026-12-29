// World-aligned surface nets. Scan along X, skipping empty space using the
// distance to the smooth oak. Only cells crossing the wood need vertices.
function oakRelief(oak,center,step,level){
 const n=[352,320,288][level],half=n/2,h=step
 const [cx,cy,cz]=center.map(v=>Math.round(v/h)*h)
 const field=oak.field(cx,cy,cz,1.9*half*h)
 const point=[],color=[],finish=[],limbPos=[],limbAxis=[],limbSide=[],faces=[]
 const limb=new Float64Array(10)
 const material=new Float32Array(7)
 const row=n+1,plane=row*row
 const values=new Float32Array(plane*2)
 const ids=new Int32Array(plane*2)
 const d=new Float64Array(8)
 const offsets=[1,row,plane]
 const fade=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
 for(let k=0;k<=n;k++){
  const z=cz+(k-half)*h,layer=(k%2)*plane,prev=plane-layer
  for(let j=0;j<=n;j++){
   const y=cy+(j-half)*h,start=layer+j*row
   for(let i=0;i<=n;i++){
    const x=cx+(i-half)*h
    const dist=field(x,y,z)
    values[start+i]=dist
    if(Math.abs(dist)>4*h){
     // Skipped samples never touch the zero set. Keep the sign for edge tests.
     const skip=Math.min(n-i,Math.floor(field.clear(x,y,z,dist)/h)-2)
     if(skip>0)values.fill(dist,start+i+1,start+i+1+skip)
     i+=Math.max(0,skip)
    }
   }
  }
  if(!k)continue
  for(let j=0;j<n;j++){
   for(let i=0;i<n;i++){
    const a=prev+j*row+i,b=layer+j*row+i
    if(Math.abs(values[a])>4*h){
     continue
    }
    d[0]=values[a];d[1]=values[a+1];d[2]=values[a+row];d[3]=values[a+row+1]
    d[4]=values[b];d[5]=values[b+1];d[6]=values[b+row];d[7]=values[b+row+1]
    let count=0,u=0,v=0,w=0
    for(let axis=0;axis<3;axis++){
     const mask=1<<axis
     for(let m=0;m<8;m++){
      if(m&mask || (d[m]<0)===(d[m+mask]<0))continue
      const t=d[m]/(d[m]-d[m+mask])
      u+=axis===0?t:m&1
      v+=axis===1?t:(m>>1)&1
      w+=axis===2?t:m>>2
      count++
     }
    }
    if(!count)continue
    const x=cx+(i+u/count-half)*h,y=cy+(j+v/count-half)*h,z=cz+(k-1+w/count-half)*h
    const dx=d[1]+d[3]+d[5]+d[7]-d[0]-d[2]-d[4]-d[6]
    const dy=d[2]+d[3]+d[6]+d[7]-d[0]-d[1]-d[4]-d[5]
    const dz=d[4]+d[5]+d[6]+d[7]-d[0]-d[1]-d[2]-d[3]
    const radius=Math.max(Math.abs(x-cx),Math.abs(y-cy),Math.abs(z-cz))/(half*h)
    const edge=fade((radius-.76)/.22)
    // Recess each outer shell under its finer neighbor, including a tapered rim.
    material.fill(0)
    const relief=oak.grain(x,y,z,field.nearby,material,[0,.1,.24][level])
    const offset=(relief-[0,.35,.73][level]-edge*[.76,1.1,1.35][level])/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1)
    const id=point.length/3
    point.push(x+offset*dx,y+offset*dy,z+offset*dz)
    const lichen=oak.moss(x,y,z)*.62,profile=material[6]+.15,light=.53+.59*fade((profile-.12)/.65)
    const moss=[.13,.20,.056]
    // Wet bark is darker, and glossier than the shader's usual range.
    const wet=oak.wet(x,y,z)
    for(let channel=0;channel<3;channel++){
     const srgb=material[channel]
     const linear=srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4
     color.push(((1-lichen)*linear*1.45+lichen*moss[channel])*light*(1-wet*[.72,.62,.5][channel]))
    }
    oak.limbPoint(x+offset*dx,y+offset*dy,z+offset*dz,field.nearby,limb)
    limbPos.push(limb[0],limb[1],limb[2],limb[3])
    // The shader also needs the relief, to tell furrows from ridge tops.
    limbAxis.push(limb[4],limb[5],limb[6],profile)
    limbSide.push(limb[7],limb[8],limb[9])
    finish.push(material[3]*(1-wet)-1.35*wet,material[4],material[5])
    ids[b]=id
    for(let axis=0;axis<3;axis++){
     if((d[0]<0)===(d[1<<axis]<0))continue
     if((!i&&axis!==0)||(!j&&axis!==1)||(k===1&&axis!==2))continue
     const p=offsets[(axis+1)%3],q=offsets[(axis+2)%3]
     const left=ids[(b-p+plane*2)%(plane*2)],back=ids[(b-q+plane*2)%(plane*2)]
     const diag=ids[(b-p-q+plane*2)%(plane*2)]
     if(d[0]<0)faces.push(id,left,diag,id,diag,back)
     else faces.push(id,back,diag,id,diag,left)
    }
   }
  }
 }
 return {position:new Float32Array(point),color:new Float32Array(color),finish:new Float32Array(finish),limbPos:new Float32Array(limbPos),limbAxis:new Float32Array(limbAxis),limbSide:new Float32Array(limbSide),index:new Uint32Array(faces)}
}
if(typeof importScripts==='function'){
 importScripts('vendor/three.min.js','assets/oak-paths.js?v=22','assets/oak-height.js?v=4','assets/hollow-shape.js?v=2','oak-surface.js?v=42')
 onmessage=({data:{center,step,level}})=>{
  const mesh=oakRelief(OakSurface,center,step,level)
  // Keep normal generation for the wider patches off the render thread.
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(mesh.position,3))
  geometry.setIndex(new THREE.BufferAttribute(mesh.index,1))
  geometry.computeVertexNormals()
  mesh.normal=geometry.attributes.normal.array
  postMessage({mesh,level,center},Object.values(mesh).map(attribute=>attribute.buffer))
 }
}
if(typeof module!=='undefined')module.exports=oakRelief
