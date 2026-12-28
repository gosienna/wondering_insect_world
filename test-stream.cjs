const assert = require('node:assert/strict')
const THREE = require('./vendor/three.min.js')
const {createBarkStream} = require('./oak-view.js')

global.location = {protocol: 'http:'}
const jobs = []
global.Worker = class {
  postMessage(request) {
    jobs.push({request, complete: this.onmessage, worker: this})
  }
  terminate() { this.terminated = true }
}
const layers = [.08, .27, .9].map((step, level) => ({step, level, mesh: {}, center: null}))
let installs = 0
const stream = createBarkStream(THREE, layers, () => installs++)
const position = new THREE.Vector3()
const tick = () => stream.update(position, false, 1 / 30)
const complete = job => job.complete({data: {mesh: {}}})
const latestJob = () => jobs.at(-1)
tick()
const rootJob = latestJob()
position.y = 2000
stream.reset(position)
tick()
assert(rootJob.worker.terminated)
complete(rootJob)
assert.equal(installs, 0)
for (let i = 0; i < layers.length; i++) {
  assert.equal(latestJob().request.level, i)
  assert.equal(latestJob().request.center[1], position.y)
  complete(latestJob())
  tick()
}
assert(layers.every(layer => layer.mesh.visible))
let built = jobs.length
for (const destination of [0, 2000]) {
  const direction = Math.sign(destination - position.y)
  while (Math.abs(position.y - destination) > .01) {
    position.y += direction * Math.min(.25, Math.abs(destination - position.y))
    tick()
    if (jobs.length > built) {
      const {level, center} = latestJob().request
      const lead = (center[1] - position.y) * direction
      assert(lead > 0 && lead <= layers[level].step * 20 + 1e-8)
      complete(latestJob())
      built = jobs.length
    }
    assert(layers.every(layer => layer.center.distanceTo(position) < layer.step * 60))
  }
}
for (let i = 0; i < 120; i++) tick()
assert.equal(jobs.length, built)
stream.update(position, true, 1 / 30)
assert(layers.every(layer => !layer.mesh.visible))
console.log('Three bark layers covered a simulated 50 m descent and ascent. Obsolete checkpoint work was discarded.')
