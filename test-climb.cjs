// Climb from the root to the underside of the lowest bough and back.
// Two overlapping legs per species run in their own processes. For the whole
// trip in one go, run `node test-climb.cjs stag whole` (or unicorn).
const {fork} = require('node:child_process')
const [species, leg] = process.argv.slice(2)
if (!species) {
  for (const name of ['stag', 'unicorn']) for (const part of ['root', 'bough']) {
    fork(__filename, [name, part]).on('exit', code => { if (code !== 0) process.exitCode = 1 })
  }
} else climb()

function climb() {
  global.THREE = require('./vendor/three.min.js')
  const assert = require('node:assert/strict')
  const oak = global.OakSurface = require('./oak-surface.js')
  const {Walker} = require('./gait.js')
  const ClimbCamera = require('./climb-camera.js')
  const V = THREE.Vector3
  const bough = oak.paths[1]
  const bearing = Math.atan2(bough[3][0], bough[3][2])
  const onTrunk = (share, y) => new oak.Frame(
    new V(Math.sin(share*bearing)*95, y, Math.cos(share*bearing)*95), new V(0, 1, 0)).p
  const [x, y, z, r] = bough[3]
  const under = new V(x, y - r, z)
  const stops = [onTrunk(.3, 130), onTrunk(.7, 165), onTrunk(1, 190), under]
  const start = leg === 'bough' ? new oak.Frame(stops[0], new V(0, 1, 0)) : oak.base
  const route = leg === 'bough' ? stops.slice(1) : leg === 'root' ? stops.slice(0, 2) : stops
  // Return along the trail left on the way up.
  const outward = route.length, trail = [start.p]

  let frame = start, goal = 0, stuck = 0, veer = 0, detours = 0, lowest = 1, ticks = 0
  let turn = 0, closest = Infinity, pulledIn = 0, frames = 0
  const walker = new Walker(0, frame.ground, species)
  const follow = new ClimbCamera(), camera = new THREE.PerspectiveCamera()
  follow.reset(frame)
  let view = null
  for (; goal < route.length; ticks++) {
    assert(ticks < 200000, species + ' did not finish, stopped before goal ' + goal)
    const to = route[goal].clone().sub(frame.world(walker.p))
    if (goal < outward && trail.at(-1).distanceTo(frame.p) > 15) trail.push(frame.p)
    if (to.length() < 6) {
      if (++goal === outward) route.push(...trail.reverse())
      continue
    }
    to.applyQuaternion(frame.q.clone().invert())
    // Some grooves are too steep to cross. Steer around them as a player would.
    if (veer > 0) veer--
    else if (walker.speed > .3) stuck = 0
    else if (walker.speed < .08 && ++stuck > 90) { stuck = 0; veer = 240; detours++ }
    const heading = Math.atan2(-to.x, -to.z) + (veer > 0 ? (detours & 2 ? 1.3 : -1.3) : 0)
    const feet = walker.legs.map(leg => frame.world(leg.foot)), normal = frame.n
    walker.walkToward(1/120, heading)
    frame = frame.follow(walker)
    assert(normal.angleTo(frame.n) < .3, species + ' flipped between contact frames')
    const planted = walker.legs.filter((leg, i) => frame.world(leg.foot).distanceTo(feet[i]) < 1e-6)
    assert(planted.length >= 3, species + ' lost tripod support')
    assert(walker.p.y - walker.ground(walker.p.x, walker.p.z) > .05, species + ' sank into the bark')
    lowest = Math.min(lowest, frame.n.y)

    // Check the camera at 60 frames per second in bursts, looking out for half of them.
    if (ticks % 2 || ticks % 960 >= 240) { if (ticks % 2 === 0) view = null; continue }
    if (!view) follow.reset(frame)
    const pitch = ticks % 1920 < 960 ? .58 : ClimbCamera.lowest
    follow.update(camera, frame, frame.world(walker.p), walker.bodyLift, {yaw: walker.yaw, pitch, zoom: 3.95}, 1/60)
    const {x, y, z} = camera.position
    const base = camera.position.clone().addScaledVector(oak.normal(camera.position, frame.field), -frame.field(x, y, z))
    closest = Math.min(closest, frame.field(x, y, z) - oak.grain(base.x, base.y, base.z, frame.field.nearby))
    if (view) turn = Math.max(turn, view.angleTo(camera.quaternion))
    view = camera.quaternion.clone()
    frames++
    if (follow.share < .5) pulledIn++
  }
  console.log({species, leg, seconds: Math.round(ticks/120), detours, lowest: lowest.toFixed(3),
    cameraTurn: turn.toFixed(3), cameraClearance: closest.toFixed(3), pulledIn: (pulledIn/frames).toFixed(3)})
  if (leg !== 'root') assert(lowest < -.95, species + ' never hung upside down')
  assert(closest > .04, 'the camera entered the bark')
  assert(turn < .12, 'the camera jumped')
}
