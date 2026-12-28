// Procedural plate and grain functions from the original bark study.
const Bark = (() => {
  const clamp = value => Math.max(0, Math.min(1, value))
  const smooth = t => t * t * (3 - 2 * t)
  function hash(x, y) {
    let bits = Math.imul(x, 374761393) + Math.imul(y, 668265263)
    bits = Math.imul(bits ^ (bits >>> 13), 1274126177)
    return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296
  }
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(x - i), v = smooth(y - j)
    return (1-v) * ((1-u)*hash(i,j) + u*hash(i+1,j))
         + v * ((1-u)*hash(i,j+1) + u*hash(i+1,j+1))
  }
  // Distance to a boundary between two neighboring bark plates.
  function plate(x, z) {
    let first = Infinity, second = Infinity
    for (let i = Math.floor(x)-1; i <= Math.floor(x)+1; i++) {
      for (let j = Math.floor(z)-1; j <= Math.floor(z)+1; j++) {
        const dx = x - i - .16 - .68 * hash(i, j)
        const dz = z - j - .16 - .68 * hash(j+113, i)
        const d = dx*dx + dz*dz
        if (d < first) {
          second = first
          first = d
        } else if (d < second) second = d
      }
    }
    return Math.sqrt(second) - Math.sqrt(first)
  }
  // Seamless fine grain for close views, generated locally for offline play.
  function createGrain(T) {
    const size = 1024
    const data = new Uint8Array(size*size*4)
    function tile(u,v,width,height) {
      const x = u*width, y = v*height
      const i = Math.floor(x), j = Math.floor(y)
      const a = smooth(x-i), b = smooth(y-j)
      const left = i%width, right = (i+1)%width
      const top = j%height, bottom = (j+1)%height
      return (1-b)*((1-a)*hash(left,top)+a*hash(right,top))
           + b*((1-a)*hash(left,bottom)+a*hash(right,bottom))
    }
    for(let j=0; j<size; j++) {
      for(let i=0; i<size; i++) {
        const u = i/size, v = j/size
        const fiber = u + .027*tile(u,v,9,7) + .006*tile(u,v,46,25)
        const flake = tile(fiber,v,30,6)
        const split = Math.abs(tile(fiber,v,42,9)-.5)
        const streak = tile(fiber,v,125,22)
        const speckle = tile(fiber,v,340,166)
        const cuts = Math.max(0,1-split*22) * smooth(flake)
        const splitFiber = Math.abs(tile(fiber,v,83,12)-.5)
        const sliver = Math.max(0,1-splitFiber*12) * smooth(1-flake)
        const value = clamp(.085 + .22*flake + .38*streak + .35*speckle
          + .34*hash(i,j) - .73*cuts - .68*sliver)
        const index = 4*(j*size+i)
        data[index] = data[index+1] = data[index+2] = Math.round(255*value)
        data[index+3] = 255
      }
    }
    const texture = new T.DataTexture(data,size,size)
    texture.generateMipmaps = true
    texture.magFilter = T.LinearFilter
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.needsUpdate = true
    return texture
  }
  return {noise, plate, createGrain}
})()
if (typeof module !== "undefined") module.exports = Bark
