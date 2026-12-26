// Draws the beetle fight and reads the player's keys. The rules live in duel.js.
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(47, innerWidth / innerHeight, .025, 70)
const renderer = new THREE.WebGLRenderer({antialias: true})
document.body.append(renderer.domElement)
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
onresize = () => {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
onresize()
scene.background = new THREE.Color(0xb8c48e)
scene.fog = new THREE.FogExp2(0xa9ad87, .066)
scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x836551, 1.32))
const sun = new THREE.DirectionalLight(0xffdeb1, 3.3)
sun.castShadow = true
Object.assign(sun.shadow.camera, {left: -6, right: 6, top: 6, bottom: -6, near: .1, far: 30})
sun.shadow.mapSize.set(1536, 1536)
sun.shadow.normalBias = .008
const rim = new THREE.DirectionalLight(0xb3deff, 1.15)
rim.position.set(-3, 2, -4)
scene.add(sun, sun.target, rim, Bark.createMesh(THREE))
const [ringX, ringZ] = duelRules.center
sun.target.position.set(ringX, Bark.ground(ringX, ringZ), ringZ)
sun.position.copy(sun.target.position).add(new THREE.Vector3(9, 5, -3))

// A pale band painted on the bark marks the ring.
{
  const steps = 720, vertices = [], indices = []
  for (let i = 0; i <= steps; i++) for (const edge of [-.035, .035]) {
    const angle = i / steps * 2 * Math.PI, radius = duelRules.radius + edge
    const x = ringX + radius * Math.cos(angle), z = ringZ + radius * Math.sin(angle)
    vertices.push(x, Bark.ground(x, z) + .025, z)
    if (i < steps && edge < 0) indices.push(2*i, 2*i+2, 2*i+1, 2*i+1, 2*i+2, 2*i+3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color: 0xfff1ad, transparent: true, opacity: .75, side: THREE.DoubleSide})))
}

// Both species share the leg model. Each side of the fight always uses one of each.
const models = {}
for (const species of ['stag', 'unicorn']) {
  const stag = createStag(THREE)
  const shell = species === 'stag' ? stag.shell : createBeetleShell(THREE, unicornModel, 'Unicorn beetle', necks.unicorn)
  const body = species === 'stag' ? stag.body : shell
  scene.add(body)
  for (const part of stag.limbs) scene.add(part.thigh, part.shin, part.toes, part.foot)
  models[species] = {body, shell, limbs: stag.limbs, feelers: species === 'stag' ? stag.feelers : []}
}

// The contact view draws every capsule, and a dot where two of them touch.
const contactView = new THREE.Group()
contactView.visible = false
scene.add(contactView)
const viewColors = [0x46fff6, 0xff9c21]
const dots = Array.from({length: 12}, () => {
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 8), new THREE.MeshBasicMaterial({color: 0xff2f4f, depthTest: false}))
  dot.renderOrder = 2
  return dot
})
let capsuleMeshes = []
function buildContactView() {
  for (const mesh of capsuleMeshes.flat()) mesh.geometry.dispose()
  contactView.clear()
  contactView.add(...dots)
  capsuleMeshes = duel.fighters.map((fighter, i) => {
    const material = new THREE.MeshBasicMaterial({color: viewColors[i], wireframe: true, transparent: true, opacity: .35})
    return fighter.capsules.map(({rest, radius}) => {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, rest[0].distanceTo(rest[1]), 4, 10), material)
      contactView.add(mesh)
      return mesh
    })
  })
}
function drawContacts() {
  duel.fighters.forEach((fighter, i) => fighter.capsules.forEach(({a, b}, j) => {
    const mesh = capsuleMeshes[i][j]
    mesh.position.copy(a).lerp(b, .5)
    mesh.quaternion.setFromUnitVectors(mesh.up, b.clone().sub(a).normalize())
  }))
  dots.forEach((dot, i) => {
    dot.visible = i < duel.contacts.length
    if (dot.visible) dot.position.copy(duel.contacts[i].point)
  })
}

// A bar over each beetle fills while it stores strength and drains as the charge runs. A ring marks a defender.
const cues = [0, 1].map(() => {
  const bar = new THREE.Group()
  const strip = (color, opacity, order) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({color, opacity, transparent: true, depthTest: false, fog: false}))
    mesh.renderOrder = order
    bar.add(mesh)
    return mesh
  }
  strip(0x102317, .75, 3).scale.set(.86, .11, 1)
  const fill = strip(0xffb52e, 1, 4)
  const guard = new THREE.Mesh(new THREE.TorusGeometry(1.15, .022, 8, 64), new THREE.MeshBasicMaterial({color: 0x7fe9ff, transparent: true, opacity: .85}))
  scene.add(bar, guard)
  return {bar, fill, guard}
})
function drawCues() {
  duel.fighters.forEach((fighter, i) => {
    const {bar, fill, guard} = cues[i], {walker, windup, charge, strength, broken} = fighter
    const full = THREE.MathUtils.lerp(...duelRules.chargeTime, strength)
    const level = charge > 0 ? strength * charge / full : broken > 0 ? 1 : windup
    // A broken charge blinks out.
    bar.visible = level > 0 && (!broken || broken > duelRules.breakRecovery - .5 && Math.floor(broken * 12) % 2 === 0)
    bar.position.copy(walker.p).y += .85
    bar.quaternion.copy(camera.quaternion)
    bar.scale.setScalar(.65)
    fill.scale.set(Math.max(.001, .8 * level), .06, 1)
    fill.position.x = -.4 + .4 * level
    fill.material.color.setHex(charge > 0 || broken > 0 || windup > .85 ? 0xff5a2e : 0xffb52e)
    // The ring blinks during the last second.
    const remaining = duelRules.hold.time - fighter.held
    guard.visible = fighter.defending && (remaining > 1 || Math.floor(remaining * 10) % 2 === 0)
    // Keep the ring near the ground, below the body.
    guard.position.set(0, -.2, 0).applyQuaternion(walker.q).add(walker.p)
    guard.quaternion.copy(walker.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), Math.PI / 2))
  })
}

const element = id => document.getElementById(id)
const beetleChoice = element('beetle')
const keys = new Set()
let duel, charging = false, holding = false, dashing = false, slow = false, dragging = false
let cameraYaw = 0, pitch = .62, zoom = 4.6, time = 0, round
function restart() {
  const player = beetleChoice.value
  duel = new Duel(Bark.ground, [player, player === 'unicorn' ? 'stag' : 'unicorn'])
  element('jaw-keys').hidden = player === 'unicorn'
  buildContactView()
}
beetleChoice.onchange = () => { restart(); beetleChoice.blur() }
restart()

onkeydown = e => {
  if (e.target === beetleChoice) return
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
  keys.add(e.code)
  if (e.repeat) return
  if (e.code === 'Space') dashing = true
  if (e.code === 'KeyF') contactView.visible = !contactView.visible
  if (e.code === 'KeyT') slow = !slow
  if (e.code === 'KeyR') restart()
}
onkeyup = e => keys.delete(e.code)
onblur = () => {
  keys.clear()
  dragging = charging = holding = false
  // Losing focus is not a release, so it must not launch a charge.
  duel.fighters[0].windup = 0
}
// The left button charges and the right one holds ground. Dragging with any button also turns the camera.
// Mouse events report each button, even while another is down. On a Mac, Control with a click counts as the right button.
let holdButton = 2
onmousedown = e => {
  if (e.target.closest?.('a, select')) return
  dragging = true
  if (e.button === 2 || e.button === 0 && e.ctrlKey) {
    holding = true
    holdButton = e.button
  } else if (e.button === 0) charging = true
}
onmouseup = e => {
  if (holding && e.button === holdButton) holding = false
  else if (e.button === 0) charging = false
  dragging = e.buttons > 0
}
oncontextmenu = e => e.preventDefault()
onpointermove = e => {
  if (!dragging) return
  cameraYaw -= e.movementX * .006
  pitch = THREE.MathUtils.clamp(pitch + e.movementY * .005, .08, 1.42)
}
onwheel = e => zoom = THREE.MathUtils.clamp(zoom * Math.exp(e.deltaY * .001), 1.65, 8)

const held = (plus, minus) => keys.has(plus) - keys.has(minus)
let previous = performance.now(), pending = 0
function frame(now) {
  const dt = Math.min(.06, (now - previous) / 1000) * (slow ? .22 : 1)
  previous = now
  time += dt
  pending += dt
  const step = 1/120
  while (pending >= step) {
    // The camera keeps still during a dash, so A and D pick its direction instead of turning.
    const turn = duel.fighters[0].dash || dashing ? 0 : held('KeyA', 'KeyD')
    duel.step(step, {
      drive: held('KeyW', 'KeyS'), turn, heading: cameraYaw,
      windup: charging, defend: holding, dash: dashing && [held('KeyD', 'KeyA'), held('KeyW', 'KeyS')],
      look: {lift: held('ArrowUp', 'ArrowDown'), turn: held('ArrowLeft', 'ArrowRight'), jaw: held('KeyQ', 'KeyC')}
    })
    dashing = false
    cameraYaw += turn * Walker.turnRate * step
    pending -= step
  }
  // Each round starts with new walkers and the camera behind the player.
  if (round !== duel.fighters) {
    round = duel.fighters
    cameraYaw = 0
  }
  duel.fighters.forEach(({walker}, i) => {
    const {body, shell, limbs, feelers} = models[duel.species[i]]
    body.position.copy(walker.p)
    body.quaternion.copy(walker.q)
    poseNeck(shell, walker.neckAngles)
    feelers.forEach((feeler, j) => feeler.rotation.y = .15 * Math.sin(time * 4 + j * 2))
    walker.legs.forEach((leg, j) => poseStagLeg(limbs[j], leg))
  })
  if (contactView.visible) drawContacts()

  const [player, rival] = duel.fighters.map(f => f.walker)
  // Look a little toward the rival so both beetles stay in view.
  const focus = player.p.clone().lerp(rival.p, .3)
  const reach = zoom * Math.cos(pitch)
  camera.position.copy(focus).add(new THREE.Vector3(reach * Math.sin(cameraYaw), zoom * Math.sin(pitch), reach * Math.cos(cameraYaw)))
  camera.position.y = Math.max(camera.position.y, Bark.ground(camera.position.x, camera.position.z) + .24)
  camera.lookAt(focus.x, focus.y + .1, focus.z)

  drawCues()

  const {windup, charge, recovery, broken, defending, held: heldTime, holdWait, dashWait} = duel.fighters[0]
  element('score').textContent = duel.score.join(' · ')
  element('charge').textContent = broken > 0 ? 'Charge broke' : charge > 0 ? 'Charging' : windup ? 'Strength ' + Math.round(windup * 100) + '%' : recovery > 0 ? 'Catching breath' : 'Hold left mouse to charge'
  element('hold').textContent = defending ? 'Holding ground · ' + (duelRules.hold.time - heldTime).toFixed(1) + ' s' : holdWait > 0 ? 'Hold ready in ' + holdWait.toFixed(1) + ' s' : 'Hold ready'
  element('dash').textContent = dashWait > 0 ? 'Dash recovering' : 'Dash ready'
  element('banner').textContent = duel.winner === null ? '' : duel.winner === 0 ? 'You win the round' : 'Your rival wins the round'
  element('status').textContent = [slow && '0.22×', contactView.visible && 'Touching parts · ' + duel.contacts.length].filter(Boolean).join('　')
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
