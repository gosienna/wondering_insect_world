global.THREE=require('./vendor/three.min.js')
const B=require('./oak-surface.js'), build=require('./oak-relief.js')
const assert=require('node:assert/strict')
// Groove walls are steep on purpose, so a long edge is not a fault by itself.
// Check that neighbors sit in adjacent cells and that a tall edge follows
// continuous bark instead of bridging a tear in the height function.
for(const frame of [B.base,new B.Frame(new THREE.Vector3(0,120,110),new THREE.Vector3(0,1,0)),B.checkpoints().find(s=>s.name==='Lower branch').frame]){
 const center=frame.p.toArray()
 for(const [i,h] of [.08,.27,.9].entries()){
  // The builder samples the bark once per vertex, in vertex order.
  const wood=[],heights=[]
  let nearby,spread
  const m=build({...B,grain(x,y,z,limbs,material,wider){
   const height=B.grain(x,y,z,limbs,material,wider)
   wood.push(x,y,z);heights.push(height);nearby=limbs;spread=wider
   return height
  }},center,h,i)
  assert.equal(heights.length*3,m.position.length)
  let max=0,walls=0
  const a=new THREE.Vector3(),b=new THREE.Vector3(),p=new THREE.Vector3()
  for(let j=0;j<m.index.length;j++){
   const from=m.index[j],to=m.index[j%3===2?j-2:j+1]
   a.fromArray(wood,3*from);b.fromArray(wood,3*to)
   const run=a.distanceTo(b)
   assert(run<3.5*h,'a triangle joins distant cells')
   max=Math.max(max,b.fromArray(m.position,3*to).distanceTo(p.fromArray(m.position,3*from)))
   if(from>to||Math.abs(heights[from]-heights[to])<Math.max(.45,2*run))continue
   walls++
   b.fromArray(wood,3*to)
   // Close in on the steepest part. A wall flattens out as the gap shrinks; a tear does not.
   const bark=t=>{p.lerpVectors(a,b,t);return B.grain(p.x,p.y,p.z,nearby,null,spread)}
   let low=0,size=1
   for(let k=0;k<11;k++){
    size/=4
    let drop=-1,start=low
    for(let q=0;q<4;q++){
     const d=Math.abs(bark(low+(q+1)*size)-bark(low+q*size))
     if(d>drop){drop=d;start=low+q*size}
    }
    low=start
   }
   assert(Math.abs(bark(low+size)-bark(low))<.01,'the bark height jumps at '+p.toArray())
  }
  assert(max>0)
  if(i===0){
   // Compare contact and rendered triangles on a beetle-sized footprint.
   const geometry=new THREE.BufferGeometry()
   geometry.setAttribute('position',new THREE.BufferAttribute(m.position,3))
   geometry.setIndex(new THREE.BufferAttribute(m.index,1))
   const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial())
   const ray=new THREE.Raycaster()
   let maxGap=0
   for(const x of [-1,-.5,0,.5,1])for(const z of [-1,-.5,0,.5,1]){
    const contact=frame.ground(x,z)
    ray.set(frame.world(new THREE.Vector3(x,contact+2,z)),frame.n.clone().negate())
    const hit=ray.intersectObject(mesh,false)[0]
    assert(hit,'missing rendered bark at a contact sample')
    maxGap=Math.max(maxGap,Math.abs(hit.distance-2))
   }
   console.log('Worst contact-to-mesh gap in millimetres:',(maxGap*25).toFixed(2))
   assert(maxGap<.2,'rendered bark diverges from contact by more than 5 mm')
  }
  console.log(center,i,m.index.length/3,'longest edge',max,'walls checked',walls)
 }
}

// These neighboring points on the starting root used to select different
// sections of the same limb and produce a 1.34-unit step in the contact height.
const rootField = B.field(...B.rootCrest.p.toArray(), 27)
const rootHeight = (x, y, z) => B.grain(x, y, z, rootField.nearby)
assert(Math.abs(rootHeight(-1.71744, 39.65005, 192.83388) -
                rootHeight(-1.68906, 39.68250, 192.80313)) < .2)
