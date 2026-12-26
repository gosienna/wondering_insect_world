global.THREE = require('./vendor/three.min.js')
const assert = require('node:assert')
const {ground} = require('./bark.js')
const {Duel, duelRules, headingTo} = require('./duel.js')
const {closestPoints} = require('./contact.js')
const point = (...p) => new THREE.Vector3(...p)

// Crossing, end to end and parallel segments.
const gap = (...ends) => { const [p, q] = closestPoints(...ends); return p.distanceTo(q) }
assert(Math.abs(gap(point(-1,0,0), point(1,0,0), point(0,1,-1), point(0,1,1)) - 1) < 1e-9)
assert(Math.abs(gap(point(0,0,0), point(1,0,0), point(3,0,0), point(4,0,0)) - 2) < 1e-9)
assert(Math.abs(gap(point(0,0,0), point(1,0,0), point(0,.5,0), point(1,.5,0)) - .5) < 1e-9)

const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647
const still = {lift: 0, turn: 0, jaw: 0}
const facing = duel => headingTo(duel.fighters[0].walker.p, duel.fighters[1].walker.p)

// Both beetles push head on across flat ground. Return how far the player advances during one move.
const {windupTime, chargeTime, swing, stance} = duelRules
// Just short of the limit, where the hold breaks.
const full = windupTime * .97
for (const species of [['unicorn', 'stag'], ['stag', 'unicorn']]) {
  const contest = ({drive = 1, held = 0, defend = false, rival = {}}) => {
    const duel = new Duel(() => 0, species)
    let rivalMove = {}
    duel.opponent.think = () => ({drive: 1, turn: 0, heading: Math.PI, look: still, ...rivalMove})
    const run = (time, controls) => {
      for (let i = 0; i < Math.round(time * 120); i++) duel.step(1/120, {drive: 1, turn: 0, heading: 0, look: still, ...controls})
    }
    run(1.5)
    assert(duel.contacts.length)
    run(held, {windup: true})
    const stored = duel.fighters[0].windup
    if (rival.windup) { rivalMove = {windup: true}; run(full, {drive, defend}); rivalMove = {} }
    else rivalMove = rival
    const [before, rivalBefore] = duel.fighters.map(f => f.walker.p.z)
    run(chargeTime[1], {drive, defend})
    return {
      gain: before - duel.fighters[0].walker.p.z, stored,
      rivalPushed: rivalBefore - duel.fighters[1].walker.p.z,
      depth: Math.max(0, ...duel.contacts.map(c => c.depth))
    }
  }
  const gain = options => contest(options).gain
  const charges = [.2, .6, full].map(held => gain({held}))
  const results = {
    standing: gain({drive: 0}), pushing: gain({}), charges,
    chargedWhileStanding: gain({drive: 0, rival: {windup: true}}),
    chargedWhileDefending: gain({defend: true, rival: {windup: true}}),
    defenderPushed: contest({held: full, rival: {defend: true}}).rivalPushed
  }
  console.log(species[0], JSON.stringify(results, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v))
  const clash = contest({held: full, rival: {defend: true}})
  console.log('overlap after charging a defender', clash.depth.toFixed(3), 'advance', clash.gain.toFixed(2))
  assert(results.standing < -.1 && Math.abs(results.pushing) < .1)
  assert(charges[0] > .05 && charges[1] > charges[0] * 1.3 && charges[2] > charges[1] * 1.3)
  // Holding past the limit loses the strength, and the button must be released before storing more.
  assert(contest({held: windupTime + .1}).stored === 0 && contest({held: 3}).stored === 0)
  assert(Math.abs(gain({held: windupTime + .1})) < charges[0] + swing.back)
  assert(results.chargedWhileStanding < -.5)
  assert(Math.abs(results.chargedWhileDefending) < .1 && results.defenderPushed < .1)
}
{
  // A defending beetle cannot walk or turn, and drops its stored strength.
  const duel = new Duel(() => 0)
  duel.opponent.think = () => ({drive: 0, turn: 0, look: still})
  const standing = duel.fighters[0].walker.p.y
  for (let i = 0; i < 60; i++) duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still, windup: true})
  const {walker} = duel.fighters[0], start = walker.p.clone()
  for (let i = 0; i < 240; i++) duel.step(1/120, {drive: 1, turn: 1, heading: 1, look: still, defend: true})
  assert(Math.hypot(start.x - walker.p.x, start.z - walker.p.z) < 1e-6 && walker.yaw === 0)
  // The body drops while defending and rises again afterwards.
  assert(Math.abs(standing - walker.p.y - (stance.fight - stance.defend)) < .002)
  for (let i = 0; i < 120; i++) duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still})
  assert(Math.abs(standing - walker.p.y) < .002)
  assert(duel.fighters[0].charge === 0)

  // The body rocks back during the hold while the feet stay in front, then swings past where it started.
  const from = walker.p.z
  const turns = Math.floor(full * 120)
  let early = 0
  for (let i = 0; i < turns; i++) {
    duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still, windup: true})
    if (i === Math.floor(turns / 3)) early = walker.p.z - from
  }
  const rocked = walker.p.z - from
  for (let i = 0; i < swing.forwardTime * 120; i++) duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still})
  console.log({early: early.toFixed(2), rocked: rocked.toFixed(2), swungForward: (from - walker.p.z).toFixed(2)})
  assert(early > swing.back * .4 && rocked > swing.back * .9 && walker.p.z < from - swing.ahead * .9)
}

{
  // Holding ground runs out after 3 seconds and needs a release and 3 more seconds. Dashes cover their distance.
  const {hold, dash} = duelRules
  const duel = new Duel(() => 0), [fighter] = duel.fighters, {walker} = fighter
  duel.opponent.think = () => ({drive: 0, turn: 0, look: still})
  const run = (time, controls) => {
    let defended = 0
    for (let i = 0; i < Math.round(time * 120); i++) {
      duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still, ...controls})
      if (fighter.defending) defended++
    }
    return defended / 120
  }
  assert(Math.abs(run(8, {defend: true}) - hold.time) < .02)
  run(.1)
  assert(Math.abs(run(1, {defend: true}) - 1) < .02)
  run(.1)
  assert(run(hold.wait - .2, {defend: true}) === 0 && run(1, {defend: true}) > .8)
  run(1)
  for (const [direction, x, z] of [[[0,1],0,-1], [[0,-1],0,1], [[1,0],1,0], [[-1,0],-1,0], [[0,0],0,-1]]) {
    const start = walker.p.clone()
    duel.step(1/120, {drive: 0, turn: 0, heading: 0, look: still, dash: direction})
    run(1)
    const moved = walker.p.clone().sub(start)
    assert(Math.hypot(moved.x - x * dash.distance, moved.z - z * dash.distance) < .02)
    // Return to the start so the rival stays out of reach.
    walker.p.copy(start)
    run(1)
  }
}

// Name one player style on the command line to run only its fights.
const only = process.argv[2]
// Whole fights on the bark: bodies stay apart, legs keep their length and feet stay on the ground.
const players = {
  idle: () => ({drive: 0}),
  push: duel => ({drive: 1, heading: facing(duel)}),
  charge: duel => ({drive: 1, heading: facing(duel), windup: duel.fighters[0].windup < .9}),
  // Dashes sideways whenever it can, and otherwise pushes.
  dash: duel => ({drive: 1, heading: facing(duel), dash: [duel.score[0] % 2 ? 1 : -1, 0]}),
  // Defends whenever the rival has visibly stored strength or is charging, and charges otherwise.
  mixed: duel => {
    const [own, rival] = duel.fighters
    const defend = rival.charge > 0 || rival.windup > .6 && own.windup < .5
    return {drive: 1, heading: facing(duel), defend, windup: own.windup < .9}
  }
}
for (const species of [['unicorn', 'stag'], ['stag', 'unicorn']]) for (const [name, play] of Object.entries(players)) {
  if (only && only !== name) continue
  const total = [0, 0], depths = []
  for (let seed = 1; seed <= 6; seed++) {
    const duel = new Duel(ground, species, random(seed * 977))
    for (let i = 0; i < 7200; i++) {
      duel.step(1/120, {turn: 0, heading: 0, look: still, ...play(duel)})
      if (duel.contacts.length) depths.push(Math.max(...duel.contacts.map(c => c.depth)))
      for (const {walker} of duel.fighters) {
        assert(Number.isFinite(walker.p.lengthSq() + walker.yaw))
        for (const {hip, joint, ankle, foot, reference} of walker.legs) {
          assert(foot.y >= ground(foot.x, foot.z) - 1e-7)
          assert(Math.abs(joint.distanceTo(hip) - reference.upperLength) < 1e-4)
          assert(Math.abs(joint.distanceTo(ankle) - reference.lowerLength) < 1e-4)
        }
      }
    }
    duel.score.forEach((wins, i) => total[i] += wins)
  }
  depths.sort((a, b) => a - b)
  const median = depths[depths.length >> 1]
  console.log({you: species[0], name, score: total.join('-'), overlap: median.toFixed(3), worst: depths.at(-1).toFixed(2)})
  assert(median < .06 && depths[Math.floor(depths.length * .95)] < .25)
  if (name === 'idle') assert(total[0] === 0 && total[1] > 6)
  if (name === 'mixed') assert(total[0] > 0)
}
