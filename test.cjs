global.THREE=require('./vendor/three.min.js')
const {Walker}=require('./gait.js'),assert=require('node:assert')
const oak = require('./oak-surface.js')
// Controlled slopes isolate stride, clearance and steering from route selection.
const surfaces = {incline: (x, z) => .12*x - .08*z,
  undulating: (x, z) => .16*Math.sin(x*1.5) + .09*Math.cos(z*2)}

// The tarsus bends at its joints, but its four links never stretch.
function checkTarsus(tarsus, foot, ankle, reference) {
  assert.equal(tarsus.length, 5)
  assert(tarsus[0].equals(foot) && tarsus[4].equals(ankle))
  for (let i = 1; i < 5; i++) {
    assert(Math.abs(tarsus[i].distanceTo(tarsus[i-1]) - reference.toe.length()/4) < 1e-6)
  }
}

// Swinging feet clear a log and a ledge in one smooth arc.
const obstacles = {
  log: (x, z) => .4*Math.sqrt(Math.max(0, 1 - ((z+2.5)/.7)**2)),
  ledge: (x, z) => .45*THREE.MathUtils.smoothstep(-z, 2, 2.35)
}
for (const species of ['stag', 'unicorn']) for (const [name, ground] of Object.entries(obstacles)) {
  const w = new Walker(0, ground, species)
  for (let i = 0; i < 900; i++) {
    const before = w.legs.map(l => l.foot.clone())
    w.tick(1/120, 1, 0)
    let planted = 0
    w.legs.forEach((l, j) => {
      if (l.foot.equals(before[j])) planted++
      assert(Math.abs(l.foot.y - before[j].y) < .12, species + ' foot jumped at the ' + name)
      for (const p of l.tarsus) assert(p.y > ground(p.x, p.z) - .02, species + ' tarsus entered the ' + name)
    })
    assert(planted >= 3)
  }
  assert(w.p.z < -5)
}

for (const species of ['stag', 'unicorn']) {
  const walker = new Walker(0, () => 0, species)
  const standingHeight = walker.p.y
  const swayByTripod = [0, 0]
  let peakLift = 0
  let exchanges = 0
  for (let i = 0; i < 360; i++) {
    const group = walker.group
    walker.tick(1/120, 1, 0)
    peakLift = Math.max(peakLift, walker.p.y - standingHeight)
    if (group !== walker.group) {
      exchanges++
      assert(Math.abs(walker.p.y - standingHeight) < 1e-9)
    } else if (walker.bodyLift > .015) {
      swayByTripod[group] = walker.q.y
    }
  }
  assert(peakLift > .02 && exchanges > 8)
  assert(swayByTripod[0] > 0 && swayByTripod[1] < 0)
  for (let i = 0; i < 240; i++) walker.tick(1/120, 0, 0)
  assert(Math.abs(walker.p.y - standingHeight) < 1e-9)
}
for(const species of ["stag","unicorn"]) for(const [habitat,ground] of Object.entries(surfaces)){
  for(const heading of [0,Math.PI/2,-Math.PI/2,Math.PI,2*Math.PI+.1]){
    const w=new Walker(0,ground,species)
    for(let i=0;i<480;i++)w.walkToward(1/120,heading)
    assert(Math.cos(w.yaw-heading)>.9999)
    assert(-w.p.x*Math.sin(heading)-w.p.z*Math.cos(heading)>2)
    assert(Math.abs(w.p.x*Math.cos(heading)-w.p.z*Math.sin(heading))<.08)
  }
  // Sideways steps keep the heading. A diagonal is no faster than walking straight.
  for(const [forward,strafe] of [[0,1],[0,-1],[1,1],[-1,-1]]){
    const w=new Walker(0,ground,species)
    for(let i=0;i<480;i++){
      const before=w.legs.map(l=>l.foot.clone())
      w.walkToward(1/120,0,0,forward,strafe)
      assert(w.legs.filter((l,j)=>l.foot.equals(before[j])).length>=3)
      for(const {joint,ankle,hip,reference} of w.legs){
        assert(Math.abs(joint.distanceTo(ankle)-reference.lowerLength)<1e-6)
        assert(Math.abs(joint.distanceTo(hip)-reference.upperLength)<1e-6)
      }
    }
    assert(Math.abs(w.yaw)<.01&&w.p.x*strafe>1.2)
    assert(forward?-w.p.z*forward>1.5:Math.abs(w.p.z)<.05)
    assert(Math.hypot(w.speed,w.slide)<=w.topSpeed+1e-9)
  }
  let max=0, slips=0
  for(let seed=1;seed<=12;seed++){
    const w=new Walker(seed*.52,ground,species)
    for(let i=0;i<3600;i++){
      const prev=w.legs.map(l=>l.foot.clone())
      w.tick(1/120,i<1500?1:i<2400?-1:0,i<500||i>3000?0:Math.sign(Math.sin(i/190+seed)))
      let fixed=0
      w.legs.forEach(({hip,foot,joint,reference,ankle,tip,tarsus},j)=>{
        const clearance=foot.y-ground(foot.x,foot.z)
        assert(clearance>=-1e-7)
        assert(tip.y>=ground(tip.x,tip.z)-1e-7)
        assert(Math.abs(foot.distanceTo(tip)-reference.claw.length())<1e-6)
        if(foot.equals(prev[j])&&clearance<1e-6)fixed++
        max=Math.max(max,hip.distanceTo(foot))
        checkTarsus(tarsus,foot,ankle,reference)
        if(Math.abs(joint.distanceTo(ankle)-reference.lowerLength)>1e-6||Math.abs(joint.distanceTo(hip)-reference.upperLength)>1e-6)slips++
      })
      assert(fixed>=3)
    }
    assert(!w.walking)
  }
  console.log({species,habitat,max,slips});assert.equal(slips,0)
}

// Hold and swing the head at its limits while walking.
const {necks,neckLimits,neckPoint,neckWeights} = require('./neck.js')
for (const species of ['stag', 'unicorn']) {
  const degrees = angle => angle * 180 / Math.PI
  const still = new Walker(0, () => 0, species)
  const rest = still.legs.map(l => l.hip.clone())
  still.look = {lift:1, turn:1}
  for (let i = 0; i < 360; i++) still.tick(1/120, 0, 0)
  assert(Math.abs(degrees(still.neckAngles.headPitch) - neckLimits.headPitch.up) < .01)
  assert(Math.abs(degrees(still.neckAngles.headYaw) - neckLimits.headYaw.left) < .01)
  assert(Math.abs(degrees(still.neckAngles.thoraxPitch) - neckLimits.thoraxPitch.up) < .01)
  // Only the front hips ride on the prothorax.
  still.legs.forEach((l, i) => assert((l.hip.distanceTo(rest[i]) > .01) === (l.row === -1)))
  still.look = {lift:-1, turn:0}
  for (let i = 0; i < 360; i++) still.tick(1/120, 0, 0)
  for (const probe of necks[species].probes) {
    const point = neckPoint(necks[species], still.neckAngles, new THREE.Vector3(...probe), true)
    assert(point.applyQuaternion(still.q).add(still.p).y > 0)
  }
  console.log({species, lowered: degrees(still.neckAngles.headPitch + still.neckAngles.thoraxPitch).toFixed(1)})
  for (const [jaw, limit] of [[1, neckLimits.jaw.open], [-1, -neckLimits.jaw.close]]) {
    still.look = {lift:0, turn:0, jaw}
    for (let i = 0; i < 360; i++) still.tick(1/120, 0, 0)
    assert(Math.abs(degrees(still.neckAngles.jaw) - limit) < .01)
  }
  still.look = {lift:0, turn:0}
  for (let i = 0; i < 360; i++) still.tick(1/120, 0, 0)
  assert(Math.abs(still.neckAngles.headPitch) < 1e-6)

  for (const [habitat, ground] of Object.entries(surfaces)) {
    let slips = 0
    for (let seed = 1; seed <= 12; seed++) {
      const w = new Walker(seed * .52, ground, species)
      for (let i = 0; i < 3600; i++) {
        w.look = {lift: Math.sign(Math.sin(i / 150 + seed)), turn: Math.sign(Math.sin(i / 90))}
        w.tick(1/120, i < 1500 ? 1 : i < 2400 ? -1 : 0, i < 500 || i > 3000 ? 0 : Math.sign(Math.sin(i / 190 + seed)))
        for (const {hip, foot, joint, ankle, reference, tarsus} of w.legs) {
          assert(foot.y >= ground(foot.x, foot.z) - 1e-7)
          checkTarsus(tarsus, foot, ankle, reference)
          if (Math.abs(joint.distanceTo(ankle) - reference.lowerLength) > 1e-6 || Math.abs(joint.distanceTo(hip) - reference.upperLength) > 1e-6) slips++
        }
      }
    }
    console.log({species, habitat, headMoving: true, slips})
    assert.equal(slips, 0)
  }
}
// Only the stag's jaws leave the head, and the mouthparts between them stay on it.
assert.equal(neckWeights(necks.stag, .3, .2, -1.2)[3], 1)
assert.equal(neckWeights(necks.stag, .24, 0, -1.48)[3], 1)
assert.deepEqual(neckWeights(necks.stag, .02, .1, -.7), [0, 0, 1, 0])
assert.equal(neckWeights(necks.unicorn, .05, .3, -.95)[3], 0)

// Feet that carry the body stay fixed in world space across local frame changes.
for (const species of ['stag', 'unicorn']) {
  let frame = oak.checkpoints().find(stop => stop.name === 'Mid trunk').frame
  const walker = new Walker(0, frame.ground, species)
  const start = frame.world(walker.p)
  let frameChanges = 0
  for (let step = 0; step < 480; step++) {
    const before = walker.legs.map(leg => frame.world(leg.foot))
    walker.tick(1/120, 1, 0)
    const next = frame.follow(walker)
    if (next !== frame) frameChanges++
    frame = next
    const planted = walker.legs.filter((leg, i) =>
      frame.world(leg.foot).distanceTo(before[i]) < 1e-6)
    assert(planted.length >= 3, species + ' lost tripod support on the trunk')
  }
  assert(frameChanges > 1 && frame.world(walker.p).y > start.y + 1)
}
