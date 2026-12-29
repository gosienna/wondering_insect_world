// Play the survival rules: stamina, weather, sap, rotten bark, and the climb
// from the root to the treetop in five legs that start with no stamina.
// Each species and part runs in its own process, a few at a time.
const {fork} = require('node:child_process')
const legs = ['root', 'low', 'middle', 'high', 'top']
const [species, part] = process.argv.slice(2)
if (!species || !part) {
  const jobs = []
  for (const key of [...legs, 'hazards', 'rules']) for (const name of species ? [species] : ['stag', 'unicorn']) jobs.push([name, key])
  const next = () => {
    const job = jobs.shift()
    if (job) fork(__filename, job).on('exit', code => { if (code !== 0) process.exitCode = 1; next() })
  }
  for (let i = 0; i < 6; i++) next()
  return
}
global.THREE = require('./vendor/three.min.js')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const oak = global.OakSurface = require('./oak-surface.js')
global.Walker = require('./gait.js').Walker
const {Climb, LeafCover} = require('./climb-grip.js')
const {OakTrail, Weather} = require('./survival.js')
const {Driver} = require('./route-finder.cjs')
const V = THREE.Vector3, step = 1/120
const foliage = new Function(readFileSync(__dirname + '/assets/oak-foliage.js', 'utf8') + ';return oakFoliage')()
const leaves = new LeafCover(foliage.instances)
const report = result => console.log(JSON.stringify({species, part, ...result}))
const mid = oak.checkpoints().find(stop => stop.name === 'Mid trunk').frame
function begin(frame, options = {}) {
  const trail = new OakTrail()
  const climb = new Climb({leaves, trail, shelters: trail.shelters, ...options})
  climb.place(frame, species)
  return climb
}
function run(climb, seconds, input = {}) {
  for (let i = 0; i < seconds*120; i++) climb.tick(step, input)
}
function check(climb) {
  const p = climb.position
  assert(p.toArray().every(Number.isFinite))
  if (climb.state === 'climb') assert(climb.walker.p.y - climb.walker.ground(climb.walker.p.x, climb.walker.p.z) > .03, 'sank into the bark')
}

function rules() {
  // Sprinting and long bracing tire the beetle. Resting restores it.
  const climb = begin(mid, {trail: null, shelters: []})
  run(climb, 1, {drive: 1, sprint: true})
  const sprinted = climb.stamina
  assert(sprinted < .85)
  run(climb, 1.5, {brace: true})
  assert.equal(climb.stamina, sprinted, 'a short brace should be free')
  run(climb, 4, {brace: true})
  const braced = climb.stamina
  assert(braced < sprinted - .1)
  run(climb, 2, {drive: 1})
  assert.equal(climb.stamina, braced, 'walking should be free')
  run(climb, 5)
  assert(climb.stamina > braced + .15 && climb.resting)
  run(climb, 8, {drive: 1, sprint: true})
  assert(climb.spent && climb.events.filter(e => e === 'tired').length === 1)
  // An empty beetle still walks, but does not sprint.
  const from = climb.position
  run(climb, 2, {drive: 1, sprint: true})
  const spentSpeed = climb.position.distanceTo(from)/2
  assert(spentSpeed > .3 && spentSpeed < 1.2, 'spent speed ' + spentSpeed)

  // Tired legs can hold a wet vertical trunk through heavy rain.
  const storm = new Weather()
  storm.start('rain'); storm.damp = storm.rain = 1
  const soaked = begin(Climb.routes().beside(oak.seeps[0].top - 25, 0), {trail: null, shelters: [], weather: storm})
  soaked.stamina = 0; soaked.spent = true
  const footing = soaked.footing
  run(soaked, 20, {brace: true})
  assert.equal(soaked.state, 'climb')
  assert(soaked.footing >= footing - .1, 'a tired brace did not hold')

  // Wind warns of rain, rain costs traction, and the bark dries again.
  const weather = new Weather(), sky = begin(mid, {trail: null, shelters: [], weather})
  sky.sense()
  const dry = sky.under.traction, seen = []
  let windBefore = 0, wettest = 1
  for (let i = 0; i < 240*120; i++) {
    weather.tick(step, sky.events)
    for (const event of sky.events.splice(0)) { seen.push(event); if (event === 'rain') windBefore = weather.wind }
    if (i % 120 === 0) { sky.sense(); wettest = Math.min(wettest, sky.under.traction) }
  }
  assert.deepEqual(seen, ['wind', 'rain', 'dry'])
  assert(windBefore > .7 && wettest < .88*dry && Math.abs(sky.under.traction - dry) < 1e-6)

  // Dew restores some stamina and an acorn all of it, once each.
  const found = {}
  for (const kind of ['dew', 'acorn']) {
    const c = begin(mid), item = c.trail.items.find(v => v.kind === kind && !c.trail.shelters.some(s => s.frame.p.distanceTo(v.p) < 13))
    c.place(item.frame, species)
    c.stamina = .1
    run(c, .1)
    found[kind] = c.stamina
    assert(c.events.includes(kind) && item.wait > 0)
    c.stamina = .1
    run(c, .1)
    assert(c.stamina < .12, 'the same ' + kind + ' was taken twice')
  }
  assert(found.dew > .44 && found.dew < .5 && found.acorn === 1)

  // Shelter keeps the rain off and rests the beetle faster.
  const home = begin(mid, {weather: storm})
  home.place(home.trail.shelters[1].frame, species)
  for (const item of home.trail.items) item.wait = 1e9
  home.stamina = 0
  run(home, 5)
  assert(home.sheltered && home.under.damp === 0 && home.stamina > .6)
  report({sprinted: +sprinted.toFixed(2), spentSpeed: +spentSpeed.toFixed(2), dry: +dry.toFixed(2), wettest: +wettest.toFixed(2)})
}

// Keep off rotten bark and prefer to avoid sap and wet bark.
const careful = climb => p => {
  const patch = climb.trail.patchAt(p)
  if (patch) return patch.kind === 'rot' && patch.strength > 0 ? Infinity : 6
  return 1 + 2*oak.wet(p.x, p.y, p.z)
}

function hazards() {
  const results = []
  for (const kind of ['sap', 'rot']) {
    const count = new OakTrail().patches.filter(p => p.kind === kind).length
    for (let n = 0; n < count; n++) {
      const setup = () => {
        const climb = begin(mid), patch = climb.trail.patches.filter(p => p.kind === kind)[n]
        for (const item of climb.trail.items) item.wait = 1e9
        const at = z => new oak.Frame(OakTrail.barkPoint(patch.frame, 0, z), new V(0, 1, 0))
        climb.place(at(patch.length + 4), species)
        return {climb, patch, goal: at(-patch.length - 4).p}
      }
      const drive = (climb, driver, limit) => {
        let ticks = 0, touched = false
        while (!driver.done && climb.state === 'climb' && ticks++ < limit*120 && driver.plans < 10) {
          driver.steer()
          climb.tick(step, {drive: 1})
          check(climb)
          touched ||= !!climb.under.patch
        }
        return {seconds: Math.round(ticks/120), touched}
      }
      // Straight on into the hazard.
      const a = setup()
      const through = drive(a.climb, new Driver(a.climb, a.goal), 180)
      assert(through.touched, 'did not reach the ' + kind)
      if (kind === 'sap') assert(a.climb.events.includes('sap') && a.climb.stamina < 1 && a.climb.state === 'climb')
      else if (a.climb.state !== 'climb') {
        assert.deepEqual(a.climb.events.slice(0, 3), ['crack', 'crumble', 'slip'])
        // The sound wood behind it can be caught, and never crumbles again.
        for (let i = 0; i < 6000 && a.climb.state !== 'climb'; i++) a.climb.tick(step, {brace: true})
        assert.equal(a.patch.strength, 0)
      }
      // The way around never touches it, with a margin for the beetle's width.
      const b = setup(), wide = p => {
        const q = b.patch.frame.local(p)
        return Math.hypot(q.x/(b.patch.width*1.25 + 1), q.z/(b.patch.length*1.25 + 1)) < 1 ? Infinity : 1
      }
      const driver = new Driver(b.climb, b.goal, {weigh: wide})
      const around = drive(b.climb, driver, 400)
      results.push({kind, y: Math.round(a.patch.frame.p.y), through: through.seconds, stamina: +a.climb.stamina.toFixed(2), events: a.climb.events.join(),
        around: around.seconds, plans: driver.plans, clear: driver.done && !around.touched && b.climb.state === 'climb'})
    }
  }
  results.forEach(report)
  assert(results.every(r => r.clear), 'a hazard has no way around')
  assert(results.filter(r => r.kind === 'rot').some(r => r.events.includes('crumble')))
}

function ascend(leg) {
  // Weather runs throughout, and every leg begins as the rain starts.
  const weather = new Weather()
  weather.start('rain')
  const climb = begin(mid, {weather}), {shelters} = climb.trail
  climb.place(leg ? shelters[leg - 1].frame : oak.base, species)
  climb.stamina = 0; climb.spent = true
  const target = leg < 4 ? shelters[leg].frame.p : oak.checkpoints().at(-1).frame.p
  const driver = new Driver(climb, target, {weigh: careful(climb), reach: 6})
  let ticks = 0, brace = false, lowest = 1, tired = 0
  const events = [], from = climb.position.y
  const limit = 1100*120
  let high = from
  while (ticks++ < limit && driver.plans < 25) {
    brace = climb.state === 'climb' ? (brace ? climb.footing < .95 : climb.footing < .4) : true
    // Sprint whenever there is stamina, so the beetle keeps running out.
    if (!brace) driver.steer()
    climb.tick(step, {drive: 1, brace, sprint: !brace && !climb.spent && climb.under.damp < .1})
    check(climb)
    if (climb.spent) tired++
    lowest = Math.min(lowest, climb.footing)
    high = Math.max(high, climb.position.y)
    events.push(...climb.events.splice(0))
    if (driver.done && climb.state === 'climb') break
  }
  const count = {}
  for (const e of events) count[e] = (count[e] || 0) + 1
  const seconds = Math.round(ticks/120)
  // Resting at the end brings the stamina back.
  climb.stamina = 0; climb.spent = true
  for (const item of climb.trail.items) item.wait = 1e9
  run(climb, 8, {brace: climb.under.traction < .4})
  report({seconds, plans: driver.plans, from: Math.round(from), high: Math.round(high), end: climb.position.toArray().map(Math.round), spent: +(tired/ticks).toFixed(2), lowest: +lowest.toFixed(2), rested: +climb.stamina.toFixed(2), count})
  assert(driver.done, 'did not finish the ' + part + ' leg')
  assert.equal(climb.state, 'climb')
  assert(climb.stamina > (leg < 4 ? .9 : .2), 'could not rest at the end')
}

if (part === 'rules') rules()
else if (part === 'hazards') hazards()
else ascend(legs.indexOf(part))
