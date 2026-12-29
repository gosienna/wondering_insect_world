// Play the climbing rules on real parts of the oak: surfaces, a slippery
// shortcut, its dry detour, a drop to a lower bough and a fall to the meadow.
// Each species and route runs in its own process.
const {fork} = require('node:child_process')
const [species, route] = process.argv.slice(2)
const routes = {surfaces, shortcut, detour, drop, fall}
if (!species) {
  for (const name of ['stag', 'unicorn']) for (const key of Object.keys(routes)) {
    fork(__filename, [name, key]).on('exit', code => { if (code !== 0) process.exitCode = 1 })
  }
  return
}
global.THREE = require('./vendor/three.min.js')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const oak = global.OakSurface = require('./oak-surface.js')
global.Walker = require('./gait.js').Walker
const {Climb, LeafCover} = require('./climb-grip.js')
const V = THREE.Vector3, step = 1/120
const foliage = new Function(readFileSync(__dirname + '/assets/oak-foliage.js', 'utf8') + ';return oakFoliage')()
const leaves = new LeafCover(foliage.instances)
const seep = oak.seeps[0]
const report = result => console.log(JSON.stringify({species, route, ...result}))
routes[route]()

function begin(frame, options) {
  const climb = new Climb({leaves, ...options})
  climb.place(frame, species)
  return climb
}
// A spot on the trunk beside the middle of the seep. Aside is in game units.
function besideSeep(height, aside) {
  return Climb.routes().beside(height, aside)
}
// Head for a point, steering around bark too steep to cross.
function pilot(climb) {
  let stuck = 0, veer = 0, tries = 0
  return (target, input = {}) => {
    const to = target.clone().sub(climb.position).applyQuaternion(climb.frame.q.clone().invert())
    if (veer > 0) veer--
    else if (climb.walker.speed > .3 || input.brace || climb.state !== 'climb') stuck = 0
    else if (++stuck > 90) { stuck = 0; veer = 200; tries++ }
    climb.heading = Math.atan2(-to.x, -to.z) + (veer > 0 ? (tries & 2 ? 1.3 : -1.3) : 0)
    climb.tick(step, {drive: 1, ...input})
    check(climb)
    return target.distanceTo(climb.position)
  }
}
function check(climb) {
  const p = climb.position
  assert(p.toArray().every(Number.isFinite))
  if (climb.state === 'climb') assert(climb.walker.p.y - climb.walker.ground(climb.walker.p.x, climb.walker.p.z) > .03, 'sank into the bark')
}

function surfaces() {
  // Dry bark holds everywhere, even at a sprint on an underside.
  assert(1 > Climb.hang({y: -1}) + .3)
  const mid = oak.checkpoints().find(stop => stop.name === 'Mid trunk').frame
  const climb = begin(mid)
  let slowest = 1, sprintFooting = 1, mossy = 0
  for (let i = 0; i < 2400; i++) {
    climb.tick(step, {drive: 1, sprint: i < 600})
    check(climb)
    if (climb.under.moss > .5) { mossy++; slowest = Math.min(slowest, climb.walker.pace) }
    sprintFooting = Math.min(sprintFooting, climb.footing)
  }
  assert.equal(climb.state, 'climb')
  assert(sprintFooting > .99, 'dry bark lost footing')
  // Compare one place in its possible conditions.
  const speeds = [0, 1].map(moss => {
    const c = begin(mid)
    c.sense = () => { c.under = {traction: 1, pace: 1 - .5*moss} }
    c.sense()
    const from = c.position
    for (let i = 0; i < 240; i++) c.tick(step, {drive: 1})
    return c.position.distanceTo(from)
  })
  assert(speeds[1] < .7*speeds[0], 'moss did not slow the beetle')
  // Bracing plants all six feet.
  for (let i = 0; i < 240; i++) climb.tick(step, {drive: 1, brace: true})
  const feet = climb.walker.legs.map(leg => climb.frame.world(leg.foot))
  for (let i = 0; i < 60; i++) climb.tick(step, {drive: 1, brace: true})
  assert(climb.walker.legs.every((leg, i) => climb.frame.world(leg.foot).distanceTo(feet[i]) < 1e-6), 'a braced foot moved')
  const wet = climb.bark(besideSeep(195, 0).p, besideSeep(195, 0).field)
  const beside = climb.bark(besideSeep(195, 14).p, besideSeep(195, 14).field)
  assert(wet.wet > .8 && wet.traction < .65 && beside.wet === 0 && beside.traction > .95)
  report({sprintFooting, mossTicks: mossy, speeds: speeds.map(v => +v.toFixed(2)), wet: +wet.traction.toFixed(2)})
}

function shortcut() {
  const below = seep.top - seep.length - 5, target = besideSeep(seep.top - 2, 0).p
  // Careless climbing slips. Stopping to brace gets through.
  const results = {}
  for (const careful of [false, true]) {
    const climb = begin(besideSeep(below, 0)), go = pilot(climb)
    let brace = false, ticks = 0, lowest = 1
    while (go(target, {brace}) > 7 && ticks++ < 30000 && !climb.events.includes('slip')) {
      lowest = Math.min(lowest, climb.footing)
      brace = careful && (brace ? climb.footing < .95 : climb.footing < .4)
    }
    results[careful ? 'careful' : 'careless'] = {seconds: Math.round(ticks/120), lowest: +lowest.toFixed(2), events: climb.events.join(), rise: +(climb.position.y - below).toFixed(0)}
    if (!careful) {
      // The slip ends in a catch or a landing, or back at the tree base.
      let n = 0
      while (climb.state !== 'climb' && n++ < 6000) { climb.tick(step, {brace: true}); check(climb) }
      assert(climb.fell < 60, 'bracing did not shorten the fall')
      Object.assign(results.careless, {after: climb.events.join(), fell: +(climb.fell || 0).toFixed(0), airSeconds: +(n/120).toFixed(1)})
    }
  }
  report(results)
  assert(results.careless.events.includes('slip'))
  assert(/catch|land/.test(results.careless.after), 'a braced slip was not recovered')
  assert.equal(results.careful.events, '')
}

function detour() {
  const below = seep.top - seep.length - 5
  const climb = begin(besideSeep(below, 0)), go = pilot(climb)
  let lowest = 1, ticks = 0
  for (const target of [besideSeep(below + 4, 15).p, besideSeep(seep.top - 18, 15).p, besideSeep(seep.top - 2, 15).p]) {
    while (go(target) > 6) {
      assert(ticks++ < 30000, 'the detour did not finish')
      lowest = Math.min(lowest, climb.footing)
    }
  }
  report({seconds: Math.round(ticks/120), lowest: +lowest.toFixed(2), events: climb.events.join()})
  assert(climb.events.length === 0 && lowest > .9, 'the detour is not safe')
}

function drop() {
  // Hang below an upper bough and let go. Another bough crosses beneath it.
  const climb = begin(Climb.routes().ledge)
  const start = climb.position
  climb.tick(step, {drop: true})
  let ticks = 0, fastest = 0
  while (climb.state === 'air' && ticks++ < 6000) {
    climb.tick(step)
    check(climb)
    fastest = Math.max(fastest, climb.v.length())
  }
  const drift = Math.hypot(climb.position.x - start.x, climb.position.z - start.z)
  report({events: climb.events.join(), fell: climb.fell, seconds: +(ticks/120).toFixed(2), fastest: +fastest.toFixed(0), drift: +drift.toFixed(1), top: +climb.frame.n.y.toFixed(2)})
  assert.equal(climb.state, 'climb')
  assert(climb.events.includes('land') && climb.fell > 40)
  // The beetle can carry on climbing where it lands.
  const from = climb.position
  for (let i = 0; i < 360; i++) { climb.tick(step, {drive: 1}); check(climb) }
  assert.equal(climb.state, 'climb')
  assert(climb.position.distanceTo(from) > .5)
}

function fall() {
  const root = oak.base, mid = oak.checkpoints().find(stop => stop.name === 'Lower branch').frame
  const shelter = {name: 'Test shelter', frame: oak.checkpoints().find(stop => stop.name === 'Mid trunk').frame}
  // Far out over the meadow nothing breaks the fall.
  function plunge(climb) {
    climb.tick(step, {drop: true})
    climb.body.set(900, 300, 900)
    let ticks = 0
    while (climb.state !== 'climb' && ticks++ < 6000) { climb.tick(step); check(climb) }
    assert(climb.events.includes('lost') && climb.events.at(-1) === 'return')
  }
  const climb = begin(mid, {shelters: [shelter]})
  plunge(climb)
  assert(climb.position.distanceTo(root.p) < 5, 'the first fall should return to the tree base')
  climb.place(shelter.frame, species)
  climb.tick(step)
  assert(climb.events.includes('shelter'))
  climb.place(mid, species)
  plunge(climb)
  assert(climb.position.distanceTo(shelter.frame.p) < 5, 'the fall should return to the last shelter')
  // Leaves brake a fall.
  const thick = foliage.instances.map(([x, y, z]) => new V(x, y, z)).sort((a, b) => leaves.at(b) - leaves.at(a))[0]
  const speeds = [thick, new V(900, 700, 900)].map(p => {
    climb.place(mid, species)
    climb.tick(step, {drop: true})
    climb.body.copy(p); climb.v.set(0, -80, 0); climb.fieldAt = null
    for (let i = 0; i < 24; i++) climb.tick(step)
    return climb.v.length()
  })
  report({leafSpeed: +speeds[0].toFixed(0), openSpeed: +speeds[1].toFixed(0)})
  assert(speeds[0] < .85*speeds[1])
}
