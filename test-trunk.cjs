// Each species runs in its own process.
const {fork} = require('node:child_process')
if (!process.argv[2]) {
  for (const name of ['stag', 'unicorn']) {
    fork(__filename, [name]).on('exit', code => { if (code !== 0) process.exitCode = 1 })
  }
  return
}
global.THREE=require('./vendor/three.min.js')
const assert = require('node:assert/strict')
const {Walker} = require('./gait.js')
const oak = require('./oak-surface.js')

// Travel every way around the middle trunk. A level lap passes the seam behind the limb.
const trunk = oak.checkpoints().find(stop => stop.name === 'Mid trunk').frame
const axis = oak.paths[0][5]
function travel(species, ticks, drive) {
  let frame = trunk
  const walker = new Walker(0, frame.ground, species)
  const start = frame.world(walker.p)
  let turned = 0, bearing = Math.atan2(start.x - axis[0], start.z - axis[2])
  for (let i = 0; i < ticks && Math.abs(turned) < 2*Math.PI; i++) {
    const feet = walker.legs.map(leg => frame.world(leg.foot))
    const normal = frame.n
    drive(walker, frame, i)
    frame = frame.follow(walker)
    assert(normal.angleTo(frame.n) < .2, species + ' flipped between contact frames')
    const planted = walker.legs.filter((leg, j) => frame.world(leg.foot).distanceTo(feet[j]) < 1e-6)
    assert(planted.length >= 3, species + ' lost tripod support')
    assert(walker.p.y - walker.ground(walker.p.x, walker.p.z) > .05, species + ' sank into the bark')
    const p = frame.world(walker.p)
    const next = Math.atan2(p.x - axis[0], p.z - axis[2])
    turned += Math.atan2(Math.sin(next - bearing), Math.cos(next - bearing))
    bearing = next
  }
  return {turned, rise: frame.world(walker.p).y - start.y}
}
// Heading measured from straight up the tree, whichever way the frame has turned.
const toward = angle => (walker, frame) => {
  const sky = up.clone().applyQuaternion(frame.q.clone().invert())
  walker.walkToward(1/120, Math.atan2(-sky.x, -sky.z) + angle)
}
const up = new THREE.Vector3(0, 1, 0)
for (const species of [process.argv[2]]) {
  assert(travel(species, 1200, toward(Math.PI)).rise < -5)
  assert(travel(species, 1200, walker => walker.tick(1/120, -1, 0)).rise < -5)
  // Step sideways across contact frames while facing up the tree.
  for (const side of [1, -1]) {
    const crab = travel(species, 1200, (walker, frame) => {
      const sky = up.clone().applyQuaternion(frame.q.clone().invert())
      walker.walkToward(1/120, Math.atan2(-sky.x, -sky.z), 0, 0, side)
    })
    console.log({species, side, sideways: crab.turned.toFixed(3), rise: crab.rise.toFixed(2)})
    assert(crab.turned*side > .05 && Math.abs(crab.rise) < 1.5)
  }
  for (const side of [1, -1]) {
    const lap = travel(species, 40000, toward(side*Math.PI/2))
    console.log({species, lap: (lap.turned*180/Math.PI).toFixed(0), rise: lap.rise.toFixed(2)})
    assert(Math.abs(lap.turned) >= 2*Math.PI)
  }
}
