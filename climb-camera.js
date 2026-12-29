// Orbit camera for climbing. It turns with the bark under the beetle, so W keeps
// its meaning on walls and undersides, but eases between contact frames.
class ClimbCamera{
 constructor(){
  this.q=new THREE.Quaternion()
  this.lift=0
  this.shift=new THREE.Vector3()
  this.sight=new THREE.Vector3()
  this.share=1
 }
 reset(surface){
  this.q.copy(surface.q)
  this.lift=0;this.share=1
  // Start in place after a jump instead of easing in.
  this.settled=false
  this.shift.set(0,0,0);this.sight.set(0,0,0)
 }
 blocked(surface,p){
  const gap=surface.field(p.x,p.y,p.z)
  if(gap>=2.15)return false
  const wood=p.clone().addScaledVector(OakSurface.normal(p,surface.field),-gap)
  return gap<OakSurface.grain(wood.x,wood.y,wood.z,surface.field.nearby)+.1
 }
 // Unblocked share of the way from the beetle out to the camera.
 clear(surface,aim,offset){
  // Keep steps short when zoomed far out, but stride through open air.
  const p=new THREE.Vector3(),length=offset.length(),steps=Math.max(32,Math.ceil(length/.2))
  for(let i=1;i<=steps;i++){
   p.copy(aim).addScaledVector(offset,i/steps)
   if(this.blocked(surface,p))return (i-1)/steps
   const open=surface.field(p.x,p.y,p.z)-2.15
   if(open>0)i+=Math.floor(.5*open*steps/length)
  }
  return 1
 }
 update(camera,surface,player,bodyLift,{yaw,pitch,zoom},dt){
  const {orbitFloor}=ClimbCamera
  const ease=rate=>this.settled?1-Math.exp(-rate*dt):1
  this.q.slerp(surface.q,ease(6))
  const n=new THREE.Vector3(0,1,0).applyQuaternion(this.q)
  const aim=player.clone().addScaledVector(n,.16-bodyLift)
  // In a crevice, move the pivot away from the nearest wood until it is in the
  // open. Between two walls this leads out through the gap.
  let pivot=aim.clone()
  for(let i=0;i<60&&this.blocked(surface,pivot);i++)pivot.addScaledVector(OakSurface.normal(pivot,surface.field),.1)
  const open=pivot.clone().sub(aim)
  this.shift.lerp(open,ease(6))
  this.sight.lerp(open,ease(6))
  const eased=aim.clone().add(this.shift)
  if(this.blocked(surface,eased))this.shift.copy(open)
  else pivot=eased
  const orbit=angle=>new THREE.Vector3(
   zoom*Math.cos(angle)*Math.sin(yaw),zoom*Math.sin(angle)-.16,zoom*Math.cos(angle)*Math.cos(yaw)
  ).applyQuaternion(this.q)
  // Look over a ridge that hides the beetle before moving in close.
  const low=Math.max(orbitFloor,pitch)
  let lift=0,best=0
  for(let extra=0;low+extra<=ClimbCamera.highest&&best<.8;extra+=.15){
   const share=this.clear(surface,pivot,orbit(low+extra))
   if(share>best+.05){best=share;lift=extra}
  }
  this.lift+=(lift-this.lift)*ease(5)
  const offset=orbit(Math.min(ClimbCamera.highest,low+this.lift))
  // Move in at once so the bark never covers the lens, then ease back out.
  const share=this.clear(surface,pivot,offset)
  this.share=Math.min(share,this.share+(share-this.share)*ease(4))
  camera.position.copy(pivot).addScaledVector(offset,this.share)
  camera.up.copy(n)
  // Dragging below the lowest orbit tilts the view away from the bark,
  // which shows the forest floor from the trunk or from under a branch.
  const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw)).applyQuaternion(this.q)
  // Aim as from the full orbit, so moving in does not swing the view.
  const view=this.sight.clone().add(offset).negate()
  // Stop short of straight up, where the view would spin around its own axis.
  const tilt=Math.max(0,Math.min(orbitFloor-pitch,view.angleTo(n)-.15))
  view.applyAxisAngle(right,tilt)
  camera.lookAt(view.add(camera.position))
  this.settled=true
 }
}
// Nearest and farthest zoom. Contact frames know the wood about 27 units around.
ClimbCamera.zoom=[1.65,24]
ClimbCamera.orbitFloor=.08
ClimbCamera.lowest=-1.4
ClimbCamera.highest=1.5
if(typeof module!=='undefined')module.exports=ClimbCamera
