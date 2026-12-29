// Weather, and the places on the oak that help or hinder a climb: shelters,
// dew, acorns, sticky sap and rotten bark. climb-grip.js applies their effects.
const survivalV=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)

// Clear spells, a rising wind as warning, then rain. Bark soaks and dries slowly.
class Weather{
 constructor(){
  this.clock=0;this.phase='clear'
  this.rain=0;this.wind=.15;this.damp=0
 }
 // Jump to a phase: clear, wind or rain.
 start(phase){this.clock=0;this.phase=phase}
 tick(dt,events=[]){
  this.clock+=dt
  if(this.clock>Weather.seconds[this.phase]){
   this.start({clear:'wind',wind:'rain',rain:'clear'}[this.phase])
   events.push({clear:'dry',wind:'wind',rain:'rain'}[this.phase])
  }
  const ease=(now,goal,rate)=>now+THREE.MathUtils.clamp(goal-now,-rate*dt,rate*dt)
  const raining=this.phase==='rain'
  this.rain=ease(this.rain,raining?1:0,.2)
  this.wind=ease(this.wind,{clear:.15,wind:.75,rain:1}[this.phase],.12)
  this.damp=ease(this.damp,raining?1:0,raining?.05:.025)
 }
}
Weather.seconds={clear:110,wind:20,rain:60}

// A marked area of bark with a wavy edge.
class BarkPatch{
 constructor(kind,frame,width,length){Object.assign(this,{kind,frame,width,length});this.reset()}
 reset(){this.strength=1}
 // Above zero inside, 1 at the middle.
 at(p){
  if(p.distanceToSquared(this.frame.p)>(this.length+4)**2)return 0
  const q=this.frame.local(p)
  const edge=1+.12*Math.sin(q.z*.9)+.08*Math.sin(q.x*1.7+1)
  return Math.max(0,1-Math.hypot(q.x/this.width,q.z/this.length)/edge)
 }
}

class OakTrail{
 constructor(){
  const up=survivalV(0,1,0),s=OakSurface
  const on=(f,x,z)=>new s.Frame(OakTrail.barkPoint(f,x,z),up)
  this.sapFlow=OakTrail.openTrunkFrame(98)
  // The carved hollow, then knots up the trunk, give a falling beetle somewhere to return to.
  this.hollows=[s.hollow.frame,...[520,980,1420].map(h=>OakTrail.openTrunkFrame(h))]
  this.shelters=this.hollows.map((f,i)=>({name:(i?'Hollow knot at ':'Hollow at ')+Math.round(f.p.y/40)+' m',frame:on(f,0,i?9:44)}))
  // The first is roomy enough to walk into, so its whole chamber is shelter.
  this.shelters[0].chamber=s.hollow.frame.world(survivalV(0,-12,0))
  this.patches=[
   new BarkPatch('sap',this.sapFlow,1.8,6),
   ...[400,860,1330].map(h=>new BarkPatch('sap',OakTrail.openTrunkFrame(h),4,9)),
   ...[300,700,1240].map(h=>new BarkPatch('rot',OakTrail.openTrunkFrame(h),5,9))]
  this.items=[]
  const put=(kind,f)=>this.items.push({kind,frame:f,p:f.p.clone(),wait:0})
  // Dew sits beside every shelter and here and there around the trunk.
  this.hollows.forEach((f,i)=>put('dew',on(f,5,i?9:44)))
  for(let i=0;i<22;i++)put('dew',OakTrail.openTrunkFrame(120+i*78,i*2.4))
  for(let i=0;i<9;i++)put('acorn',OakTrail.openTrunkFrame(215+i*185,i*2.4+1))
 }
 reset(){
  for(const patch of this.patches)patch.reset()
  for(const item of this.items)item.wait=0
 }
 patchAt(p){return this.patches.find(patch=>patch.at(p)>0)}
 // Dew gathers again in the rain. A new acorn lodges after five minutes.
 tick(dt,weather){
  for(const item of this.items)if(item.wait>0)item.wait-=item.kind==='acorn'?dt:dt*(.1+(weather?.rain||0))
 }
 take(p){
  const item=this.items.find(v=>v.wait<=0&&v.p.distanceToSquared(p)<3.2**2)
  if(item)item.wait=item.kind==='acorn'?300:30
  return item
 }
 static barkPoint(f,x,z,offset=0){return f.world(survivalV(x,f.ground(x,z)+offset,z))}
 static trunkFrame(height,turn=0){
  const up=survivalV(0,1,0)
  const radial=OakSurface.rootCrest.p.clone().setY(0).normalize().applyAxisAngle(up,turn)
  const trunk=OakSurface.paths[0]
  const i=trunk.findIndex(p=>p[1]>=height)
  const a=trunk[i-1],b=trunk[i],t=(height-a[1])/(b[1]-a[1])
  const p=survivalV(a[0],height,a[2]).addScaledVector(radial,THREE.MathUtils.lerp(a[3],b[3],t))
  return new OakSurface.Frame(p,up)
 }
 // Search around the trunk for bark with room for the camera, clear of the
 // seams where buttress roots join.
 static openTrunkFrame(height,from=0){
  for(let i=0;i<36;i++){
   const f=OakTrail.trunkFrame(height,from+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/18)
   if([-5.5,0,5.5].every(z=>[-3,0,3].every(x=>{
    const p=f.world(survivalV(x,6,z))
    return f.field(p.x,p.y,p.z)>4.6
   })))return f
  }
  return OakTrail.trunkFrame(height,from)
 }
}
if(typeof module!=='undefined')module.exports={Weather,OakTrail,BarkPatch}
