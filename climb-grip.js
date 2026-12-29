// Footing, stamina, slips, falls and shelters. It drives the walker on bark and carries
// the beetle through the air, so gait.js never needs to know about falling.
const gripV=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
const gripRamp=(a,b,v)=>THREE.MathUtils.smoothstep(v,a,b)

// Leaf sprays near a point, from 0 in the open to 1 deep in the crown.
class LeafCover{
 constructor(instances=[],cell=40){
  this.cell=cell;this.cells=new Map()
  for(const [x,y,z] of instances){
   const key=this.key(x,y,z)
   if(!this.cells.has(key))this.cells.set(key,[])
   this.cells.get(key).push([x,y,z])
  }
 }
 key(x,y,z){return [x,y,z].map(v=>Math.floor(v/this.cell)).join()}
 at(p){
  let sum=0
  const {cell}=this
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(let k=-1;k<2;k++){
   for(const [x,y,z] of this.cells.get(this.key(p.x+i*cell,p.y+j*cell,p.z+k*cell))||[]){
    sum+=Math.max(0,1-Math.hypot(x-p.x,y-p.y,z-p.z)/cell)
   }
  }
  return Math.min(1,sum/2)
 }
}

// Stands in for a contact frame while no foot touches the bark. The legs hang
// in their standing pose above a flat floor that travels with the beetle.
class AirFrame{
 constructor(p,q,field){
  this.p=p.clone();this.q=q.clone();this.field=field
  this.ground=()=>0
  this.ground.unbounded=true
 }
 get n(){return gripV(0,1,0).applyQuaternion(this.q)}
 world(v){return v.clone().applyQuaternion(this.q).add(this.p)}
 local(v){return v.clone().sub(this.p).applyQuaternion(this.q.clone().invert())}
}

class Climb{
 constructor({leaves=new LeafCover(),shelters=[],home=OakSurface.base,trail=null,weather=null}={}){
  this.trail=trail
  this.weather=weather
  this.leaves=leaves
  this.shelters=shelters
  this.home={name:'Tree base',frame:home}
  this.shelter=this.home
  this.events=[]
  this.refresh()
 }
 // Start rested on an untouched oak.
 refresh(){
  this.stamina=1
  this.spent=false
  this.trail?.reset()
 }
 place(frame,species=this.species,position,yaw=0){
  this.species=species
  this.frame=frame
  this.walker=new Walker(yaw,frame.ground,species,position)
  this.state='climb'
  this.footing=1
  this.sprint=0
  this.ticks=0
  this.bracing=false
  this.braced=0
  this.resting=false
  this.sense()
 }
 changeSpecies(species){
  this.species=species
  if(this.state==='climb'){
   const {footing,walker,frame}=this
   this.place(frame,species,walker.p,walker.yaw)
   this.footing=footing
  }else this.walker=new Walker(this.walker.yaw,this.frame.ground,species)
 }
 // What the bark offers at a point on the wood.
 bark(p,field){
  const {x,y,z}=p,s=OakSurface
  const moss=s.moss(x,y,z),groove=1-gripRamp(.35,.8,s.grain(x,y,z,field.nearby))
  const smooth=1-gripRamp(2.5,5.5,s.limbRadius(x,y,z,field.nearby))
  const wet=s.wet(x,y,z),leafy=smooth*this.leaves.at(p)
  // Claws hook into a fissure even where water runs over it.
  let traction=1-.75*wet*(1-.5*groove)-.45*smooth-.15*leafy,pace=1-.5*moss
  const damp=this.sheltered?0:this.weather?.damp||0
  traction*=1-.4*damp*(1-.5*groove)
  // Sap holds the feet fast. Rotten bark holds until it crumbles, and the
  // sound wood behind it holds afterward.
  const patch=this.trail?.patchAt(p)
  const sap=patch?.kind==='sap',rot=patch?.kind==='rot'&&patch.strength>0
  if(sap){traction=Math.max(traction,1);pace*=.45}
  return {moss,wet,smooth,leafy,groove,damp,patch,sap,rot,traction,pace}
 }
 // Share of full traction needed just to hang on: least on top of a limb, most below it.
 static hang(n){return .12+.225*(1-n.y)}
 sense(){
  const w=this.walker,f=this.frame
  const p=f.world(gripV(w.p.x,w.ground(w.p.x,w.p.z),w.p.z))
  p.addScaledVector(OakSurface.normal(p,f.field),-f.field(p.x,p.y,p.z))
  this.under=this.bark(p,f.field)
 }
 // World position of the body, used by the camera, map and shelters.
 get position(){return this.frame.world(this.walker.p)}
 // Keep looking the same way in the world when the frame under the beetle changes.
 static turnInto(angle,from,to){
  const look=gripV(-Math.sin(angle),0,-Math.cos(angle)).applyQuaternion(from.q)
  const back=to.q.clone().invert(),v=look.applyQuaternion(back)
  if(Math.hypot(v.x,v.z)<.2)v.add(from.n.clone().applyQuaternion(back))
  return Math.atan2(-v.x,-v.z)
 }
 // One step of 1/120 s. Heading is the camera's, in the current frame.
 tick(dt,{drive=0,strafe=0,sprint=false,brace=false,drop=false}={}){
  this.weather?.tick(dt,this.events)
  this.trail?.tick(dt,this.weather)
  this.bracing=brace
  if(this.state==='lost'){
   this.wait-=dt
   if(this.wait<=0)this.returnToShelter()
   return
  }
  if(this.state==='air')return this.fly(dt,brace)
  if(drop)return this.release('drop',drive>0)
  const w=this.walker
  if(this.ticks++%6===0)this.sense()
  if(brace)drive=strafe=0
  if(this.spent||this.under.sap)sprint=false
  // Bracing lowers the body and sets all six feet down.
  w.crouch+=((brace?1:0)-w.crouch)*(1-Math.exp(-8*dt))
  w.pace=this.under.pace
  const moving=drive||strafe||sprint
  // Two gait steps per tick double the pace while preserving foot contacts.
  if(sprint&&!brace&&drive>=0)for(let i=0;i<2;i++)w.walkToward(dt,this.heading,0,1,strafe)
  else if(drive>0||!drive&&strafe)w.walkToward(dt,this.heading,0,drive,strafe)
  else w.tick(dt,drive,0,strafe)
  this.frame=this.frame.follow(w)
  const load=Climb.hang(this.frame.n)+(sprint&&!brace?.3:moving&&!brace?.1:0)
  // Tired legs brace just well enough to hold on.
  this.spare=this.under.traction+(brace?this.spent?.2:.3:0)-load
  this.footing=Math.min(1,this.footing+dt*(this.spare<0?this.spare:brace&&!this.spent?.9:.3))
  this.tire(dt,moving,sprint,brace)
  if(this.footing<=0)return this.release('slip')
  if(this.crumble(dt))return this.release('slip')
  this.findShelter()
 }
 // Sprinting, long bracing and pulling through sap cost stamina. Standing still
 // on bark that holds brings it back, and faster in a shelter.
 tire(dt,moving,sprint,brace){
  this.braced=brace?this.braced+dt:0
  this.resting=!moving&&!brace&&this.spare>=0
  let change=0
  if(brace)change=this.braced>2?-.05:0
  else if(sprint)change=-.2
  else if(moving)change=this.under.sap?-.02:0
  else if(this.resting)change=this.sheltered?.15:.04
  this.stamina=THREE.MathUtils.clamp(this.stamina+change*dt,0,1)
  if(this.stamina<.98){
   const item=this.trail?.take(this.position)
   if(item){
    this.stamina=Math.min(1,this.stamina+(item.kind==='acorn'?1:.35))
    this.events.push(item.kind)
   }
  }
  if(this.stamina<=0&&!this.spent){this.spent=true;this.events.push('tired')}
  if(this.stamina>=.12)this.spent=false
 }
 // Rotten bark cracks for a few seconds under the beetle before it gives way.
 crumble(dt){
  const {patch,rot,sap}=this.under
  if(sap&&patch!==this.stuck)this.events.push('sap')
  this.stuck=sap?patch:null
  if(!rot)return false
  const before=patch.strength
  patch.strength=Math.max(0,before-dt/7)
  if(before===1)this.events.push('crack')
  if(patch.strength>0)return false
  this.events.push('crumble')
  return true
 }
 findShelter(){
  const p=this.position
  this.sheltered=false
  for(const s of this.shelters)if(p.distanceTo(s.frame.p)<12||s.chamber?.distanceTo(p)<26){
   this.sheltered=true
   if(s===this.shelter)continue
   this.shelter=s
   this.events.push('shelter')
  }
 }
 release(cause,leap=false){
  const w=this.walker,f=this.frame,n=f.n.clone()
  const height=w.height,p=f.world(w.p)
  const travel=w.velocity().applyQuaternion(f.q)
  const q=f.q.clone(),air=new AirFrame(p.clone().addScaledVector(n,-height),q,f.field)
  const next=new Walker(w.yaw,air.ground,this.species)
  next.look=w.look;next.lift=w.lift;next.turn=w.turn;next.jaw=w.jaw
  this.walker=next;this.frame=air
  this.body=p
  // A chosen drop springs clear of the bark, and forward while W is held.
  // A slip only loses hold of it.
  this.v=travel.addScaledVector(n,cause==='drop'?16:0)
  if(leap)this.v.add(gripV(-Math.sin(this.heading),0,-Math.cos(this.heading)).applyQuaternion(q).multiplyScalar(14))
  this.state='air';this.cause=cause;this.airTime=0;this.dazed=.4;this.touched=false
  this.fieldAt=null;this.fallFrom=p.y
  this.events.push(cause)
 }
 fly(dt,brace){
  const s=OakSurface,p=this.body,v=this.v
  this.airTime+=dt;this.dazed-=dt
  if(!this.fieldAt||this.fieldAt.distanceTo(p)>8){this.fieldAt=p.clone();this.frame.field=s.field(p.x,p.y,p.z,20)}
  const field=this.frame.field
  // Slowed-down gravity keeps a fall readable. Leaves brake it.
  const speed=v.length()
  v.y-=90*dt
  v.multiplyScalar(Math.exp(-dt*(90*speed/130**2+2.4*this.leaves.at(p))))
  const gap=field(p.x,p.y,p.z)
  let face=gripV(0,1,0)
  if(gap<4.5){
   const n=s.normal(p,field),wood=p.clone().addScaledVector(n,-gap)
   const height=gap-s.grain(wood.x,wood.y,wood.z,field.nearby)
   const at=this.bark(wood,field),ride=this.walker.height
   const hold=at.traction+(brace?.3:0)-Climb.hang(n)
   // After a slip or a first bounce, or while bracing, the legs reach for bark beside the beetle.
   const reaching=(this.cause==='slip'||this.touched||brace)&&hold>0&&this.dazed<=0
   if(reaching&&height<2.2){v.addScaledVector(n,-60*dt);face=n}
   if(height<ride+.05){
    face=n
    const into=-v.dot(n)
    if(into>0){
     // Moss, leaves and a braced landing take the sting out of a fall.
     const limit=45*(1+.6*at.moss+.4*this.leaves.at(p)+(brace?.35:0))
     v.addScaledVector(n,into)
     // A hard hit bounces and stuns, but takes most of the speed with it.
     if(into>limit){v.multiplyScalar(.35).addScaledVector(n,.18*into);this.dazed=.25}
     this.touched=true
    }
    p.addScaledVector(n,Math.max(0,ride-height))
   }
   if(height<ride+(reaching?1:.05)){
    // Claws drag along the bark until they stop the slide.
    const rate=v.length(),drag=Math.max(20*Math.max(0,at.traction),190*hold)*dt
    v.multiplyScalar(Math.max(0,1-drag/Math.max(rate,1e-6)))
    if(this.dazed<=0&&hold>0&&v.length()<12)return this.land(n)
   }
  }
  p.addScaledVector(v,dt)
  // Turn feet first toward the bark in reach, or toward the ground.
  const f=this.frame,turn=gripV().crossVectors(f.n,face)
  const angle=f.n.angleTo(face)
  if(turn.lengthSq()<1e-8)turn.copy(gripV(1,0,0).applyQuaternion(f.q))
  f.q.premultiply(new THREE.Quaternion().setFromAxisAngle(turn.normalize(),angle*(1-Math.exp(-5*dt))))
  f.p.copy(p).addScaledVector(f.n,-this.walker.p.y)
  this.walker.solve()
  if(p.y<s.soil+this.walker.height||this.airTime>30){
   this.state='lost';this.wait=1.1
   this.events.push('lost')
  }
 }
 land(n){
  const air=this.frame,w=this.walker
  const forward=gripV(-Math.sin(w.yaw),0,-Math.cos(w.yaw)).applyQuaternion(air.q)
  if(forward.clone().projectOnPlane(n).length()<.2)forward.copy(air.n)
  const frame=new OakSurface.Frame(this.body,forward)
  const yaw=Climb.turnInto(w.yaw,air,frame)
  this.heading=Climb.turnInto(this.heading,air,frame)
  const spot=frame.local(this.body)
  this.fell=this.fallFrom-this.body.y
  this.place(frame,this.species,spot,yaw)
  this.walker.look=w.look
  this.footing=.6
  this.events.push(this.cause==='slip'&&this.fell<20?'catch':'land')
 }
 returnToShelter(){
  this.heading=0
  this.place(this.shelter.frame)
  this.stamina=Math.max(this.stamina,.5)
  this.spent=false
  this.events.push('return')
 }
}
Climb.prototype.heading=0
// Places to try the choices, shared by the test menu and test-grip.cjs.
Climb.routes=()=>{
 const s=OakSurface,seep=s.seeps[0],out=seep.reach-30,up=gripV(0,1,0)
 const beside=(height,aside)=>new s.Frame(gripV(seep.x+seep.ax*out+seep.az*aside,height,seep.z+seep.az*out-seep.ax*aside),up)
 // Under a side limb with a lower bough crossing beneath it.
 const [x,y,z,r]=s.paths[10][14]
 return {beside,start:beside(seep.top-seep.length-5,0),ledge:new s.Frame(gripV(x,y-r,z),gripV(1,0,0))}
}
if(typeof module!=='undefined')module.exports={Climb,LeafCover}
