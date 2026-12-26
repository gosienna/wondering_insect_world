const V = THREE.Vector3, up = new V(0,1,0)
const {ground} = typeof module === 'undefined' ? Bark : require('./bark.js')
const legMarkers = {
  "Front": {
    "Base": [-0.2226399, 0.304613, -0.1213018],
    "Knee": [-0.6852058, 0.5690553, -0.0991073],
    "Ankle": [-0.6435173, 0.7783158, -0.3930278],
    "Rest": [-0.6678829, 0.8767821, -0.4152326],
    "Claw": [-0.6849198, 0.9595847, -0.4187163]
  },
  "Middle": {
    "Base": [-0.2114552, -0.009059, -0.1245479],
    "Knee": [-0.6504642, 0.0, 0.1730641],
    "Ankle": [-0.7983807, -0.0576187, -0.3841162],
    "Rest": [-0.91, 0.0, -0.39],
    "Claw": [-0.9860001, 0.0, -0.389]
  },
  "Rear": {
    "Base": [-0.2368225, -0.321108, -0.1254364],
    "Knee": [-0.7495891, -0.4193722, 0.0008304],
    "Ankle": [-0.7081415, -0.7183414, -0.390673],
    "Rest": [-0.7547168, -0.8696458, -0.3745098],
    "Claw": [-0.74843, -0.9155566, -0.3765542]
  }
}

// Mirrored pose from unicorn-beetle-rotated.blend
const unicornMarkers = {
  Front: {
    Base: [-0.1222204, 0.304613, -0.1565925],
    Knee: [-0.5847863, 0.5690553, -0.134398],
    Ankle: [-0.5430978, 0.7783158, -0.2103092],
    Rest: [-0.5687879, 1.0718185, -0.2092185],
    Claw: [-0.5858248, 1.1546211, -0.2127023]
  },
  Middle: {
    Base: [-0.1110357, -0.009059, -0.1598386],
    Knee: [-0.5500447, 0.0, 0.1377734],
    Ankle: [-0.6979612, -0.0576187, -0.2013976],
    Rest: [-1.0036114, 0.0258893, -0.2072813],
    Claw: [-1.0796115, 0.0258893, -0.2062813]
  },
  Rear: {
    Base: [-0.136403, -0.321108, -0.1607271],
    Knee: [-0.6491696, -0.4193722, -0.0344603],
    Ankle: [-0.607722, -0.7183414, -0.2079544],
    Rest: [-0.6748292, -1.0846386, -0.2050983],
    Claw: [-0.6685424, -1.1305494, -0.2071427]
  },
}

// Markers are in Blender space. Mirror X, then convert Z-up to Y-up.
function legReference(side, row, pose) {
 const markers = pose[['Front','Middle','Rear'][row+1]]
 const point = ([x,y,z]) => new V(-side*x,z,-y)
 const hip = point(markers.Base)
 const bend = point(markers.Knee)
 const ankle = point(markers.Ankle)
 const rest = point(markers.Rest)
 const toe = ankle.clone().sub(rest)
 const claw = point(markers.Claw).sub(rest)
 return {
  hip, rest, toe, claw,
  axis: ankle.clone().sub(hip).normalize(),
  pole: bend.clone().sub(hip),
  upperLength: hip.distanceTo(bend),
  lowerLength: ankle.distanceTo(bend)
 }
}

// Preserve the measured ankle-to-foot length while allowing the heel to rise on uneven terrain.
function ankleAt(foot, reference, yaw, ground) {
 const offset = reference.toe.clone().applyAxisAngle(up, yaw)
 const length = offset.length()
 const groundRise = ground(foot.x+offset.x,foot.z+offset.z)-foot.y
 const rise = Math.min(length*.88, Math.max(offset.y,groundRise+.009))
 offset.y = 0
 offset.setLength(Math.sqrt(length*length-rise*rise))
 offset.y = rise
 return offset.add(foot)
}

function solveLeg(leg, orientation, origin, ground) {
 const ref = leg.reference
 leg.hip = ref.hip.clone().applyQuaternion(orientation).add(origin)
 leg.ankle = ankleAt(leg.foot, ref, leg.heading, ground)
 // When the shin would overextend, pivot the ankle around the planted foot.
 const reach = ref.upperLength + ref.lowerLength - .001
 if (leg.ankle.distanceTo(leg.hip) > reach) {
  const towardHip = leg.hip.clone().sub(leg.foot)
  const span = towardHip.length()
  const length = ref.toe.length()
  towardHip.normalize()
  const along = Math.min(length, (span**2 + length**2 - reach**2) / (2*span))
  const radial = leg.ankle.clone().sub(leg.foot)
  radial.addScaledVector(towardHip, -radial.dot(towardHip))
  radial.setLength(Math.sqrt(Math.max(0,length**2 - along**2)))
  leg.ankle.copy(leg.foot).addScaledVector(towardHip,along).add(radial)
 }
 const axis = leg.ankle.clone().sub(leg.hip)
 const distance = axis.length()
 axis.normalize()
 const rotation = new THREE.Quaternion().setFromUnitVectors(
  ref.axis.clone().applyQuaternion(orientation), axis
 ).multiply(orientation)
 const pole = ref.pole.clone().applyQuaternion(rotation)
 pole.addScaledVector(axis, -pole.dot(axis)).normalize()
 const along = (distance**2 + ref.upperLength**2 - ref.lowerLength**2) / (2*distance)
 const offset = Math.sqrt(Math.max(0, ref.upperLength**2 - along**2))
 leg.joint = leg.hip.clone().addScaledVector(axis, along).addScaledVector(pole, offset)

 const tip = ref.claw.clone().applyAxisAngle(up,leg.heading)
 // Find the pitch at which the measured claw span meets the local surface.
 const length = tip.length()
 const floor = ground(leg.foot.x,leg.foot.z)
 tip.y = 0
 tip.normalize()
 let low = -Math.PI/2, high = Math.PI/2
 for (let i=0; i<11; i++) {
  const angle = (low+high)/2
  const run = length*Math.cos(angle)
  const rise = ground(leg.foot.x+tip.x*run,leg.foot.z+tip.z*run)-floor
  if (length*Math.sin(angle) < rise) low = angle
  else high = angle
 }
 tip.multiplyScalar(length*Math.cos(high))
 tip.y = length*Math.sin(high)
 leg.tip = tip.add(leg.foot)
}
class Walker{
 constructor(yaw=0, surface=ground, species="stag", position=new V()){
  this.ground=surface
  this.unicorn = species === "unicorn"
  this.height = this.unicorn ? -unicornMarkers.Middle.Rest[2] : .38
  this.p=position.clone();this.yaw=yaw;this.speed=this.spin=0
  this.q=new THREE.Quaternion();this.pose(1)
  this.group=0;this.phase=0;this.walking=false
  this.legs=[]
  for(const side of [-1,1])for(const row of [-1,0,1]){
   const leg={side,row,group:(row===0)^(side===1)}
   leg.reference = legReference(side,row,this.unicorn ? unicornMarkers : legMarkers)
   leg.heading = yaw
   leg.foot=this.goal(leg,0);this.legs.push(leg)
  }
  this.solve()
 }
 pose(t){
  const {x,z}=this.p,c=Math.cos(this.yaw),s=Math.sin(this.yaw)
  const h=(a,b)=>this.ground(x+a*c+b*s,z-a*s+b*c)
  const r=new V(1,(h(.5,0)-h(-.5,0)),0)
  const back=new V(0,(h(0,.6)-h(0,-.6))/1.2,1)
  const normal=back.clone().cross(r).normalize()
  normal.applyAxisAngle(up,this.yaw)
  this.normal??=normal.clone()
  this.normal.lerp(normal,t).normalize()
  r.set(c,0,-s);back.crossVectors(r,this.normal).normalize()
  r.crossVectors(this.normal,back)
  this.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r,this.normal,back))
  // Bridge narrow cracks so the abdomen clears the neighboring ridges.
  const support = Math.max(h(0,0),h(.23,0),h(-.23,0),h(0,.48),h(0,-.48))
  this.p.y += (support + this.height - this.p.y) * t
 }
 goal(l,lead){
  const a=this.yaw+lead*this.spin
  const v = l.reference.rest.clone().setY(0)
  v.applyAxisAngle(up,a)
  v.add(this.p).addScaledVector(new V(-Math.sin(a),0,-Math.cos(a)),lead*this.speed)
  v.x=Math.max(-15.9,Math.min(15.9,v.x));v.z=Math.max(-15.9,Math.min(15.9,v.z))
  v.y=this.ground(v.x,v.z)
  // Reserve reach for the body to move over the planted tripod.
  const hip = l.reference.hip.clone().applyQuaternion(this.q).add(this.p)
  const reserve = this.unicorn ? (Math.abs(this.speed) + Math.abs(this.spin) > .01 ? .145 : .001) : (l.row === -1 ? .20 : .14)
  const reach = l.reference.upperLength + l.reference.lowerLength - reserve
  for (let i=0; i<10 && ankleAt(v,l.reference,a,this.ground).distanceTo(hip)>reach; i++) {
   v.lerp(hip,.055)
   v.y=this.ground(v.x,v.z)
  }
  return v
 }
 solve(){
  for (const leg of this.legs) solveLeg(leg,this.q,this.p,this.ground)
 }
 static get turnRate(){ return 1.75 }
 walkToward(dt,heading,turn=0){
  // Take the shorter arc and pivot before advancing on sharp turns.
  const delta=heading-this.yaw
  const error=Math.atan2(Math.sin(delta),Math.cos(delta))
  const steer=turn+(6*error-.55*(this.spin-turn*Walker.turnRate))/Walker.turnRate
  const drive=THREE.MathUtils.smoothstep(Math.cos(error),.87,1)
  this.tick(dt,drive,THREE.MathUtils.clamp(steer,-1,1))
 }
 tick(dt,drive,turn){
  this.speed+=(drive*1.38-this.speed)*(1-Math.exp(-12*dt))
  this.spin+=(turn*Walker.turnRate-this.spin)*(1-Math.exp(-14*dt))
  this.yaw+=this.spin*dt
  this.p.x=THREE.MathUtils.clamp(this.p.x-Math.sin(this.yaw)*this.speed*dt,-14.5,14.5)
  this.p.z=THREE.MathUtils.clamp(this.p.z-Math.cos(this.yaw)*this.speed*dt,-14.5,14.5)
  this.pose(1-Math.exp(-20*dt))
  if(!this.walking){
   const error=g=>Math.max(...this.legs.filter(l=>l.group===g).map(l=>l.foot.distanceTo(this.goal(l,0))))
   if(error(this.group)<.075&&error(1-this.group)>.12)this.group=1-this.group
   if(error(this.group)>.075){
    this.walking=true;this.phase=0
    this.duration=(this.unicorn ? .125 : .17)/(1+.55*Math.abs(this.speed)+.62*Math.abs(this.spin))
    for(const l of this.legs)if(l.group===this.group){
     const lead = this.duration*1.43
     l.from = l.foot.clone()
     l.to = this.goal(l,lead)
     l.startHeading = l.heading
     l.endHeading = this.yaw + lead*this.spin
    }
   }
  }
  if(this.walking){
   const t=this.phase=Math.min(1,this.phase+dt/this.duration),u=t*t*(3-2*t)
   for(const l of this.legs)if(l.group===this.group){
    l.foot.lerpVectors(l.from,l.to,u)
    // Turn claws only during the swing so planted feet stay anchored.
    l.heading = THREE.MathUtils.lerp(l.startHeading,l.endHeading,u)
    const bow = l.side * .08 * 4*u*(1-u)
    l.foot.x += bow * Math.cos(l.heading)
    l.foot.z -= bow * Math.sin(l.heading)
    l.foot.y=Math.max(this.ground(l.foot.x,l.foot.z),l.foot.y)+.135*16*t*t*(1-t)**2
   }
   if(t===1){this.walking=false;this.group=1-this.group}
  }
  this.solve()
 }
}
if(typeof module!=='undefined')module.exports={Walker,ground}
