// Plans walkable routes over the real bark for the tests, the way a player
// picks ridges and gaps by eye. Needs global THREE and OakSurface.
const V = THREE.Vector3
const stride = 2
const directions = Array.from({length: 12}, (_, i) => [Math.sin(i*Math.PI/6), Math.cos(i*Math.PI/6)])
const key = p => Math.round(p.x/1.3) + ',' + Math.round(p.y/1.3) + ',' + Math.round(p.z/1.3)

// A small binary heap ordered by estimated total cost.
class Queue {
  constructor() { this.items = [] }
  push(item) {
    const a = this.items
    let i = a.push(item) - 1
    while (i && a[(i - 1) >> 1].total > item.total) { a[i] = a[(i - 1) >> 1]; i = (i - 1) >> 1 }
    a[i] = item
  }
  pop() {
    const a = this.items, top = a[0], last = a.pop()
    if (a.length) {
      let i = 0
      while (true) {
        let c = 2*i + 1
        if (c >= a.length) break
        if (c + 1 < a.length && a[c + 1].total < a[c].total) c++
        if (a[c].total >= last.total) break
        a[i] = a[c]; i = c
      }
      a[i] = last
    }
    return top
  }
}

// Weigh returns a cost multiplier for a point, or Infinity to keep off it.
function findRoute(from, to, {weigh = () => 1, reach = 3, limit = 40000, eager = 1.3} = {}) {
  const open = new Queue(), best = new Map(), up = new V(0, 1, 0)
  const start = {p: from.clone(), cost: 0, total: 0, parent: null}
  open.push(start); best.set(key(from), 0)
  let nearest = start, gap = Infinity, count = 0
  while (open.items.length && count++ < limit) {
    const node = open.pop()
    if (node.cost > best.get(key(node.p))) continue
    const distance = node.p.distanceTo(to)
    if (distance < gap) { gap = distance; nearest = node }
    if (distance < reach) break
    const forward = Math.abs(node.n?.y || 0) > .95 ? new V(1, 0, 0) : up
    const frame = new OakSurface.Frame(node.p, forward)
    const base = frame.ground(0, 0)
    for (const [dx, dz] of directions) {
      // The same slope limit that stops the walker, sampled along the step.
      let last = base, steepest = 0
      for (let d = .33; d <= stride + .01; d += .333) {
        const h = frame.ground(dx*d, dz*d)
        steepest = Math.max(steepest, (h - last)/.333)
        last = h
      }
      if (!(steepest < 1.75)) continue
      const p = frame.world(new V(dx*stride, last, dz*stride))
      p.addScaledVector(OakSurface.normal(p, frame.field), -frame.field(p.x, p.y, p.z))
      if (p.distanceTo(node.p) > 2.5*stride || p.y < 0) continue
      const weight = weigh(p)
      if (weight === Infinity) continue
      const cost = node.cost + p.distanceTo(node.p)*(1 + Math.max(0, steepest - .8)*2)*weight
      const id = key(p)
      if (cost < (best.get(id) ?? Infinity)) {
        best.set(id, cost)
        open.push({p, n: frame.n, cost, total: cost + eager*p.distanceTo(to), parent: node})
      }
    }
  }
  const points = []
  for (let node = nearest; node; node = node.parent) points.unshift(node.p)
  return {points, reached: gap < reach, gap, count}
}

// Follow a route, planning again around any spot where the beetle gets stuck.
class Driver {
  constructor(climb, target, {weigh = () => 1, reach = 3} = {}) {
    Object.assign(this, {climb, target, weigh, reach, blocked: [], still: 0, plans: 0})
    this.plan()
  }
  plan() {
    this.plans++
    const weigh = p => {
      if (this.blocked.some(q => q.distanceToSquared(p) < 2.3**2)) return 12
      return this.weigh(p)
    }
    this.route = findRoute(this.climb.position, this.target, {weigh, reach: this.reach})
    this.i = 0
    this.best = 0; this.still = 0
  }
  get done() { return this.climb.position.distanceTo(this.target) < this.reach + 2.5 }
  // Point the heading at the route and return whether to walk.
  steer() {
    const {climb, route: {points}} = this, p = climb.position
    let near = this.i, gap = Infinity
    for (let k = this.i; k < Math.min(points.length, this.i + 8); k++) {
      const d = points[k].distanceTo(p)
      if (d < gap) { gap = d; near = k }
    }
    if (near > this.i) { this.i = near; this.still = 0 }
    const to = points[Math.min(points.length - 1, this.i + 1)].clone().sub(p)
    to.applyQuaternion(climb.frame.q.clone().invert())
    climb.heading = Math.atan2(-to.x, -to.z)
    if (++this.still > 900*(climb.under.sap ? 3 : 1) || gap > 9 || this.i >= points.length - 2 && !this.done && this.still > 400) {
      this.blocked.push(points[Math.min(points.length - 1, this.i + 1)].clone())
      this.plan()
    }
  }
}
module.exports = {findRoute, Driver}
