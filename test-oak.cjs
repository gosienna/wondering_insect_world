// Each species runs in its own process.
const {fork}=require('node:child_process')
if(!process.argv[2]){
 for(const name of ['stag','unicorn'])fork(__filename,[name]).on('exit',code=>{if(code!==0)process.exitCode=1})
 return
}
global.THREE=require('./vendor/three.min.js')
const assert=require('node:assert/strict')
const oak=require('./oak-surface.js')
const {Walker}=require('./gait.js')
for(const species of [process.argv[2]]){
 let frame=oak.base
 const w=new Walker(0,frame.ground,species)
 // Hold W. The groove walls stop a straight climb sooner or later, but the
 // first metre stays open.
 const onTrunk=()=>frame.p.y>oak.base.p.y+40
 for(let i=0;i<33000 && !onTrunk();i++){
   w.tick(1/120,1,0)
   for(const leg of w.legs){
     assert(Math.abs(leg.joint.distanceTo(leg.ankle)-leg.reference.lowerLength)<1e-5)
     assert(Math.abs(leg.joint.distanceTo(leg.hip)-leg.reference.upperLength)<1e-5)
   }
   {
     const points=w.legs.map(l=>frame.world(l.foot))
     frame=frame.follow(w)
     w.legs.forEach((l,j)=>assert(frame.world(l.foot).distanceTo(points[j])<1e-6))
   }
 }
 console.log(species,frame.p.toArray(),frame.n.toArray())
 assert(onTrunk(),species+' was stopped too early')
}
const stops=oak.checkpoints()
assert.equal(stops.length,5)
assert(Math.abs(stops[4].frame.p.y/40-50)<.05)
for(const {name,frame} of stops){
 console.log(name,frame.p.y/40)
 assert(Math.abs(frame.field(...frame.p.toArray()))<.01)
 for(const species of [process.argv[2]]){
  let local=frame
  const w=new Walker(0,local.ground,species)
  for(let i=0;i<360;i++){
   w.tick(1/120,1,0)
   local=local.follow(w)
   assert(w.legs.every(l=>Number.isFinite(l.foot.y)&&Math.abs(l.joint.distanceTo(l.ankle)-l.reference.lowerLength)<1e-5))
  }
  assert(local.world(w.p).distanceTo(frame.p)>2)
 }
}
