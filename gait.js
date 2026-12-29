const V = THREE.Vector3, up = new V(0,1,0)
const {ground} = typeof module === 'undefined' ? OakSurface : require('./oak-surface.js')
const neckRig = typeof module === 'undefined' ? {necks,neckSpeed,neckAngles,neckPoint} : require('./neck.js')
// Mirrored pose from stag-beetle-rigged.blend
const stagMarkers = {
  Front: {
    Base: [-0.23, 0.062, -0.157],
    Knee: [-0.4733535, 0.1842174, 0.0314813],
    Ankle: [-0.5760754, 0.4829412, -0.1178086],
    Rest: [-0.6017655, 0.7764439, -0.1167179],
    Claw: [-0.6188024, 0.8592465, -0.1202017]
  },
  Middle: {
    Base: [-0.23, -0.076, -0.105],
    Knee: [-0.4384408, -0.0988463, 0.0344694],
    Ankle: [-0.7421825, -0.0687053, -0.1298965],
    Rest: [-1.0760424, -0.1509075, -0.1472521],
    Claw: [-1.1520426, -0.1509075, -0.1462522]
  },
  Rear: {
    Base: [-0.2800144, -0.32565, -0.1190086],
    Knee: [-0.4046749, -0.541738, 0.0148105],
    Ankle: [-0.424765, -0.8061039, -0.1329256],
    Rest: [-0.4218828, -1.1644073, -0.1214364],
    Claw: [-0.415596, -1.2103181, -0.1234808]
  },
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
function legReference(side, row, unicorn) {
 const name = ['Front','Middle','Rear'][row+1]
 const markers = (unicorn ? unicornMarkers : stagMarkers)[name]
 const point = ([x,y,z]) => new V(-side*x,z,-y)
 const base = point(markers.Base)
 const bend = point(markers.Knee)
 const ankle = point(markers.Ankle)
 const rest = point(markers.Rest)
 const toe = ankle.clone().sub(rest)
 const claw = point(markers.Claw).sub(rest)
 return {
  hip: base, rest, toe, claw,
  axis: ankle.clone().sub(base).normalize(),
  pole: bend.clone().sub(base),
  upperLength: base.distanceTo(bend),
  lowerLength: ankle.distanceTo(bend)
 }
}

// Extra pitch of each tarsus link, from the claw to the ankle. The far links lie along
// the bark and the near ones curl up toward the raised ankle.
const tarsusCurl = [0,.1,.22,.36]
// Lay four rigid links from the foot to the ankle, lifting each one over the ground below it.
function tarsusAt(foot, reference, yaw, ground) {
 const flat = reference.toe.clone().setY(0).applyAxisAngle(up, yaw).normalize()
 const length = reference.toe.length(), link = length / tarsusCurl.length
 const rest = Math.asin(reference.toe.y / length)
 const chain = [foot.clone()]
 for (const curl of tarsusCurl) {
  const from = chain.at(-1)
  let pitch = rest + curl
  // Raising a link shortens its run, so look again at the ground it now covers.
  for (let i=0; i<3; i++) {
   const run = link*Math.cos(pitch)
   for (const share of [.5,1]) {
    const floor = ground(from.x+flat.x*run*share, from.z+flat.z*run*share)
    pitch = Math.max(pitch, Math.min(1.35, Math.atan2(floor+.006*share-from.y, run*share)))
   }
  }
  const next = from.clone().addScaledVector(flat, link*Math.cos(pitch))
  next.y += link*Math.sin(pitch)
  chain.push(next)
 }
 return chain
}
// Turn every link part of the way toward one direction. Link lengths never change.
function bendTarsus(chain, direction, share) {
 const bent = [chain[0].clone()]
 for (let i=1; i<chain.length; i++) {
  const step = chain[i].clone().sub(chain[i-1]), length = step.length()
  step.divideScalar(length).lerp(direction, share).setLength(length)
  bent.push(step.add(bent[i-1]))
 }
 return bent
}

function solveLeg(leg, orientation, origin, ground) {
 const ref = leg.reference
 leg.hip = leg.mount.clone().applyQuaternion(orientation).add(origin)
 // A planted tarsus keeps its shape until the foot moves.
 const laid = leg.laid
 if (!laid || laid.ground !== ground || laid.heading !== leg.heading || !laid.chain[0].equals(leg.foot)) {
  leg.laid = {ground, heading:leg.heading, chain:tarsusAt(leg.foot, ref, leg.heading, ground)}
 }
 let chain = leg.laid.chain
 // When the knee would overextend or fold too far, flex and straighten the tarsus over the planted foot.
 const gap = chain.at(-1).distanceTo(leg.hip)
 const longest = ref.upperLength + ref.lowerLength - .001
 const shortest = Math.abs(ref.upperLength - ref.lowerLength) + .001
 if (gap > longest || gap < shortest) {
  const far = gap > longest
  const direction = leg.hip.clone().sub(leg.foot).normalize().multiplyScalar(far ? 1 : -1)
  let low = 0, high = 1
  for (let i=0; i<14; i++) {
   const share = (low+high)/2
   const reach = bendTarsus(chain,direction,share).at(-1).distanceTo(leg.hip)
   if (far ? reach > longest : reach < shortest) low = share
   else high = share
  }
  chain = bendTarsus(chain,direction,high)
 }
 // A foothold beyond the limb's reach stays a target while the claw hangs free.
 const ankle = chain.at(-1), spanToAnkle = ankle.distanceTo(leg.hip)
 if(spanToAnkle>longest || spanToAnkle<shortest){
  const miss=ankle.clone().sub(leg.hip).setLength(Math.max(shortest,Math.min(longest,spanToAnkle))).add(leg.hip).sub(ankle)
  chain=chain.map(p=>p.clone().add(miss))
 }
 // The joints run from the claw to the ankle.
 leg.tarsus = chain
 leg.actualFoot = chain[0].clone()
 leg.ankle = chain.at(-1).clone()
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
 leg.tip = tip.add(leg.actualFoot)
}
// Highest a foot will lift to clear an obstacle, and its lift over open ground.
const highestStep = .5, usualStep = .135, stepMargin = .05

class Walker{
 constructor(yaw=0, surface=ground, species="stag", position=new V()){
  this.ground=surface
  this.unicorn = species === "unicorn"
  // The restored abdomen extends .245 units below the body origin.
  this.height = this.unicorn ? .265 : .26
  // Strides are 30% longer at half the original step rate, so top speed is .65 of the original.
  this.topSpeed = 1.38 * .65
  // A sideways step has less room to reach than a forward stride.
  this.sideSpeed = this.topSpeed * .6
  this.p=position.clone();this.yaw=yaw;this.speed=this.slide=this.spin=0
  this.bodyLift = 0
  // Share of normal speed the bark allows, and how low the body is braced.
  this.pace = 1
  this.crouch = 0
  this.q=new THREE.Quaternion();this.pose(1)
  this.group=0;this.phase=0;this.walking=false
  // Requested and current head movement, each from -1 to 1.
  this.look={lift:0,turn:0,jaw:0};this.lift=this.turn=this.jaw=0
  this.neck=neckRig.necks[species];this.neckAngles=neckRig.neckAngles(0,0)
  this.legs=[]
  for(const side of [-1,1])for(const row of [-1,0,1]){
   const leg={side,row,group:(row===0)^(side===1)}
   leg.reference = legReference(side,row,this.unicorn)
   leg.heading = yaw
   leg.mount = leg.reference.hip.clone()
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
  this.p.y += (support + this.height * (1 - .3*this.crouch) - this.p.y) * t
 }
 // Movement across the ground at a heading. Slide is positive to the beetle's right.
 velocity(heading=this.yaw){
  const s=Math.sin(heading),c=Math.cos(heading)
  return new V(this.slide*c-this.speed*s,0,-this.speed*c-this.slide*s)
 }
 goal(l,lead){
  const a=this.yaw+lead*this.spin
  const v = l.reference.rest.clone().setY(0)
  v.applyAxisAngle(up,a)
  v.add(this.p).addScaledVector(this.velocity(a),lead)
  if(!this.ground.unbounded){
   v.x=Math.max(-15.9,Math.min(15.9,v.x));v.z=Math.max(-15.9,Math.min(15.9,v.z))
  }
  v.y=this.ground(v.x,v.z)
  const excess = this.reachExcess(l,a,lead)
  const hip = l.mount.clone().applyQuaternion(this.q).add(this.p)
  for (let i=0; i<10 && excess(v)>0; i++) {
   v.lerp(hip,.055)
   v.y=this.ground(v.x,v.z)
  }
  return v
 }
 // How far a foothold lies beyond comfortable reach. Zero or less can be used.
 reachExcess(l,heading,lead){
  // Reserve reach for the body to move over the planted tripod.
  const hip = l.mount.clone().applyQuaternion(this.q).add(this.p)
  const moving = Math.hypot(this.speed,this.slide) + Math.abs(this.spin) > .01
  const reserve = this.unicorn ? (moving ? .15 : .001) : (moving ? .25 : .09)
  const reach = l.reference.upperLength + l.reference.lowerLength - reserve
  // The long stance also needs reach for where the hip will be when this foot lifts again.
  const later = hip.clone().addScaledVector(this.velocity(),2*lead)
  return foot => {
   const ankle = tarsusAt(foot,l.reference,heading,this.ground).at(-1)
   const now = ankle.distanceTo(hip)-reach
   return lead>0 ? Math.max(now, ankle.distanceTo(later)-reach-reserve+.03) : now
  }
 }
 // Point on the swing path before any lift, with a share of the outward bow.
 swingPoint(l,t,share=1){
  const u=t*t*(3-2*t)
  const heading=THREE.MathUtils.lerp(l.startHeading,l.endHeading,u)
  const bow=share*l.side*(this.unicorn ? .16224 : .2028)*4*u*(1-u)
  const point=l.from.clone().lerp(l.to,u)
  point.x+=bow*Math.cos(heading)
  point.z-=bow*Math.sin(heading)
  return point
 }
 // Sweep the whole path at liftoff and find one smooth arc that clears every ridge on it.
 sweep(l){
  let lift=usualStep
  for(let i=2;i<=14;i++){
   const t=i/16, bump=16*t*t*(1-t)**2
   const point=this.swingPoint(l,t)
   lift=Math.max(lift,(this.ground(point.x,point.z)-point.y)/bump+stepMargin)
  }
  return Math.min(highestStep,lift)
 }
 solve(){
  for (const leg of this.legs) solveLeg(leg,this.q,this.p,this.ground)
 }
 // Ease the head and prothorax toward the requested pose and carry the front hips along.
 moveNeck(dt){
  const ease=1-Math.exp(-neckRig.neckSpeed*dt)
  this.turn+=(this.look.turn-this.turn)*ease
  this.jaw+=((this.look.jaw||0)-this.jaw)*ease
  let target=this.look.lift
  if(target<0){
   // Stop lowering where the mouthparts or jaws would meet the ground, or a front leg would run out of reach.
   const clear=amount=>{
    const angles=neckRig.neckAngles(amount,this.turn)
    const reaches=this.legs.every(l=>{
     if(l.row!==-1)return true
     const r=l.reference
     const hip=neckRig.neckPoint(this.neck,angles,r.hip,false).applyQuaternion(this.q).add(this.p)
     return hip.distanceTo(l.foot)<r.upperLength+r.lowerLength+r.toe.length()-.004
    })
    return reaches&&this.neck.probes.every(probe=>{
     const p=neckRig.neckPoint(this.neck,angles,new V(...probe),true).applyQuaternion(this.q).add(this.p)
     return p.y>this.ground(p.x,p.z)+.012
    })
   }
   if(!clear(target)){
    let low=0,high=target
    for(let i=0;i<8;i++){
     const middle=(low+high)/2
     if(clear(middle))low=middle
     else high=middle
    }
    target=low
   }
  }
  this.lift+=(target-this.lift)*ease
  this.neckAngles=neckRig.neckAngles(this.lift,this.turn,this.jaw)
  for(const l of this.legs)if(l.row===-1)l.mount=neckRig.neckPoint(this.neck,this.neckAngles,l.reference.hip,false)
 }
 static get turnRate(){ return 1.75 }
 // Face a heading while walking along it, sideways or both.
 walkToward(dt,heading,turn=0,forward=1,strafe=0){
  // Take the shorter arc and pivot before advancing on sharp turns.
  const delta=heading-this.yaw
  const error=Math.atan2(Math.sin(delta),Math.cos(delta))
  const steer=turn+(6*error-.55*(this.spin-turn*Walker.turnRate))/Walker.turnRate
  const drive=THREE.MathUtils.smoothstep(Math.cos(error),.87,1)
  this.tick(dt,drive*forward,THREE.MathUtils.clamp(steer,-1,1),drive*strafe)
 }
 tick(dt,drive,turn,strafe=0){
  this.p.y -= this.bodyLift
  // A diagonal is no faster than its two directions allow.
  const push=Math.max(1,Math.hypot(drive,strafe))
  drive*=this.pace/push;strafe*=this.pace/push
  this.speed+=(drive*this.topSpeed-this.speed)*(1-Math.exp(-12*dt))
  this.slide+=(strafe*this.sideSpeed-this.slide)*(1-Math.exp(-12*dt))
  this.spin+=(turn*Walker.turnRate-this.spin)*(1-Math.exp(-14*dt))
  this.yaw+=this.spin*dt
  let pace=Math.hypot(this.speed,this.slide)
  if(this.ground.travelFactor && pace>.00001){
   const way=this.velocity().divideScalar(pace)
   const grip=this.ground.travelFactor(this.p.x,this.p.z,way.x,way.z)
   const limit=Math.min(1,this.topSpeed*grip/pace)
   this.speed*=limit;this.slide*=limit;pace*=limit
  }
  this.p.addScaledVector(this.velocity(),dt)
  if(!this.ground.unbounded){
   this.p.x=THREE.MathUtils.clamp(this.p.x,-14.5,14.5)
   this.p.z=THREE.MathUtils.clamp(this.p.z,-14.5,14.5)
  }
  this.pose(1-Math.exp(-20*dt))
  this.moveNeck(dt)
  if(!this.walking){
   const error=g=>Math.max(...this.legs.filter(l=>l.group===g).map(l=>l.foot.distanceTo(this.goal(l,0))))
   if(error(this.group)<.075&&error(1-this.group)>.12)this.group=1-this.group
   if(error(this.group)>.075){
    this.walking=true;this.phase=0
    // Shorten the swing on tight turns to stay within leg reach.
    const turnFraction = Math.abs(this.spin) / Walker.turnRate
    const swingDuration = this.unicorn ? .288 - .034 * turnFraction : .284 - .076 * turnFraction
    // Quicken the first step while accelerating, or the planted feet trail too far.
    const current = pace / this.topSpeed
    const wanted = Math.hypot(drive, strafe*this.sideSpeed/this.topSpeed)
    const hurry = current + 3 * Math.max(0, wanted - current)
    this.duration = swingDuration / (1 + .759 * hurry + .62 * Math.abs(this.spin))
    for(const l of this.legs)if(l.group===this.group){
     const lead = this.duration*(this.unicorn ? 1.43 : 1.6)
     l.from = l.foot.clone()
     l.to = this.goal(l,lead)
     l.startHeading = l.heading
     l.endHeading = this.yaw + lead*this.spin
     l.lift = this.sweep(l)
    }
   }
  }
  this.bodyLift = 0
  if(this.walking){
   const t=this.phase=Math.min(1,this.phase+dt/this.duration),u=t*t*(3-2*t)
   // The body settles at the tripod exchange and rises over the supporting legs.
   const rise = Math.sin(Math.PI * t) ** 2
   const movement = THREE.MathUtils.clamp(pace / this.topSpeed + .25 * Math.abs(this.spin) / Walker.turnRate, 0, 1)
   this.bodyLift = .026 * movement * rise
   this.p.y += this.bodyLift
   const sway = (this.group === 0 ? 1 : -1) * .0286 * movement * rise
   this.q.multiply(new THREE.Quaternion().setFromAxisAngle(up, sway))
   for(const l of this.legs)if(l.group===this.group){
    // Turn claws only during the swing so planted feet stay anchored.
    l.heading = THREE.MathUtils.lerp(l.startHeading,l.endHeading,u)
    const bump = 16*t*t*(1-t)**2
    const place = share => {
     l.foot.copy(this.swingPoint(l,t,share))
     l.foot.y=Math.max(this.ground(l.foot.x,l.foot.z)+.02*bump,l.foot.y+l.lift*bump)
    }
    place(1)
    // Where the full outward bow is beyond reach, use as much of it as the leg allows.
    const ref = l.reference
    const hip = l.mount.clone().applyQuaternion(this.q).add(this.p)
    const stretched = () => tarsusAt(l.foot,ref,l.heading,this.ground).at(-1).distanceTo(hip) > ref.upperLength + ref.lowerLength - .001
    if (stretched()) {
     let low = 0, high = 1
     for (let i=0; i<10; i++) {
      const share = (low+high)/2
      place(share)
      if (stretched()) high = share
      else low = share
     }
     place(low)
    }
   }
   if(t===1){this.walking=false;this.group=1-this.group}
  }
  this.solve()
 }
}
if(typeof module!=='undefined')module.exports={Walker,solveLeg,tarsusAt,ground,stagMarkers}
