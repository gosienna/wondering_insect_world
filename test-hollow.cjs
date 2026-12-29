global.THREE=require('./vendor/three.min.js')
const assert=require('node:assert/strict')
const oak=require('./oak-surface.js'),build=require('./oak-relief.js')
const {Walker}=require('./gait.js')
const V=THREE.Vector3,up=new V(0,1,0),{hollow}=oak,home=hollow.frame

// Both beetles climb from the bark below, over the lip and onto the back wall.
for(const species of ['stag','unicorn']){
 let frame=new oak.Frame(home.world(new V(0,home.ground(0,44),44)),up)
 const w=new Walker(0,frame.ground,species)
 let deepest=0,second=0
 for(;second<120&&deepest>-18;second+=1/120){
  const normal=frame.n
  w.tick(1/120,1,0)
  if(Math.hypot(w.p.x,w.p.z)>.65)frame=frame.advance(w)
  assert(normal.angleTo(frame.n)<.4,species+' flipped at the lip')
  assert(w.p.y-w.ground(w.p.x,w.p.z)>.05,species+' sank into the hollow')
  deepest=Math.min(deepest,home.local(frame.world(w.p)).y)
 }
 console.log(species,'reached the back wall after',second.toFixed(1),'s')
 assert(deepest<=-18,species+' did not get inside')
}

// Feet inside the hollow meet the same surface the relief grid builds.
const mesh=build(oak,home.world(new V(0,-22,0)).toArray(),.27,1)
const geometry=new THREE.BufferGeometry()
geometry.setAttribute('position',new THREE.BufferAttribute(mesh.position,3))
geometry.setIndex(new THREE.BufferAttribute(mesh.index,1))
// The scan skips empty space. A skip across wood leaves long, torn triangles.
let torn=0
const corner=i=>new V().fromArray(mesh.position,3*i)
for(let i=0;i<mesh.index.length;i+=3){
 const [a,b]=[corner(mesh.index[i]),corner(mesh.index[i+1])]
 if(a.distanceTo(b)>4)torn++
}
assert.equal(torn,0,'the relief grid skipped over wood')
const wall=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial()),ray=new THREE.Raycaster()
for(const [x,z] of [[0,0],[-4,4],[4,-2]]){
 const start=home.world(new V(x,-8,z))
 ray.set(start,home.n.clone().negate())
 const hit=ray.intersectObject(wall,false)[0]
 assert(hit,'no wall behind the opening')
 const local=new oak.Frame(hit.point,up),foot=local.world(new V(0,local.ground(0,0),0))
 // This grid is drawn .35 below the climbing surface.
 const gap=Math.abs(foot.clone().sub(hit.point).dot(local.n)-.35)
 console.log('gap in millimetres',(gap*25).toFixed(1))
 assert(gap<.25)
}
