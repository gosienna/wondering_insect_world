// Wind ripples on a gently rolling bed of sand. Sample the same triangles as PlaneGeometry.
const Sand = (() => {
  const extent = 24
  const resolution = 16
  const segments = extent * 2 * resolution
  const stride = segments + 1
  const elevations = new Float32Array(stride * stride)
  const crests = new Float32Array(elevations.length)
  for (let row = 0; row < stride; row++) {
    const z = row / resolution - extent
    for (let col = 0; col < stride; col++) {
      const x = col / resolution - extent
      const index = row * stride + col
      const dune = .52*Math.sin(.41*x+.23*z) + .38*Math.cos(.58*z-.13*x)
      const phase = 6.3*z + 1.86*x + 1.15*Math.sin(1.3*x+.5*z) + .39*Math.cos(2.6*x-.7*z)
      const ridge = Math.sin(phase) - .23*Math.sin(2*phase)
      const amplitude = .044 + .019*Math.cos(.74*x-.86*z)
      elevations[index] = dune + amplitude*ridge
      crests[index] = .5 + .4*ridge
    }
  }

  function ground(x,z) {
    const u = (x+extent)*resolution, v = (z+extent)*resolution
    const i = Math.floor(u), j = Math.floor(v)
    const a = u-i, b = v-j, k = j*stride+i
    if (a+b <= 1) return elevations[k]*(1-a-b) + elevations[k+1]*a + elevations[k+stride]*b
    return elevations[k+stride+1]*(a+b-1) + elevations[k+stride]*(1-a) + elevations[k+1]*(1-b)
  }

  function createMesh(T) {
    let seed = 157
    const random = () => (seed = seed*16807 % 2147483647) / 2147483647
    const terrain = new T.Group()
    const geo = new T.PlaneGeometry(extent*2,extent*2,segments,segments).rotateX(-Math.PI/2)
    const colors = new Float32Array(elevations.length*3)
    const valley = new T.Color(0xc48451), sunlit = new T.Color(0xffdfa0)
    const color = new T.Color()
    for (let i=0; i<elevations.length; i++) {
      geo.attributes.position.setY(i,elevations[i])
      color.copy(valley).lerp(sunlit,.22+.65*crests[i])
      color.multiplyScalar(.94+.12*random()).toArray(colors,i*3)
    }
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    geo.computeVertexNormals()

    const size = 512
    const pixels = new Uint8Array(size*size*4)
    for (let i=0; i<pixels.length; i+=4) {
      const mineral = random()
      const value = mineral < .035 ? 58 : 135 + 120*random()
      pixels[i] = value
      pixels[i+1] = value*(.94+.06*random())
      pixels[i+2] = value*(.87+.13*random())
      pixels[i+3] = 255
    }
    const grains = new T.DataTexture(pixels,size,size)
    grains.wrapS = grains.wrapT = T.RepeatWrapping
    grains.repeat.set(16,16)
    grains.generateMipmaps = true
    grains.minFilter = T.LinearMipmapLinearFilter
    grains.magFilter = T.LinearFilter
    grains.anisotropy = 4
    grains.needsUpdate = true
    const sand = new T.Mesh(geo,new T.MeshStandardMaterial({
      vertexColors:true, map:grains, bumpMap:grains, bumpScale:.18, roughness:.9
    }))
    sand.receiveShadow = sand.castShadow = true
    terrain.add(sand)

    // Small mineral fragments collect in the troughs.
    const chips = new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
      new T.MeshStandardMaterial({roughness:.86}),18000)
    const dummy = new T.Object3D()
    const palette = [0xffe6bc,0xc0895c,0x925939,0x664339,0xf4c286]
    for (let i=0; i<chips.count; i++) {
      const x = random()*34-17, z = random()*34-17
      const index = Math.round((z+extent)*resolution)*stride + Math.round((x+extent)*resolution)
      const radius = .007 + random()**5 * (.055-.036*crests[index])
      dummy.position.set(x,ground(x,z),z)
      dummy.scale.set(radius,.58*radius,.8*radius)
      dummy.rotation.set(random(),random()*6,random())
      dummy.updateMatrix()
      chips.setMatrixAt(i,dummy.matrix)
      chips.setColorAt(i,color.setHex(palette[Math.floor(random()*palette.length)]))
    }
    chips.castShadow = chips.receiveShadow = true
    terrain.add(chips)

    // Tufts of sun-bleached grass frame the trail.
    const tuftScale = 3.2
    const stalks = [], shades = []
    for (let tuft=0; tuft<155; tuft++) {
      const x = random()*34-17, z = random()*34-17
      if (Math.hypot(x,z)<3 || (x>-3 && x<8 && z>-10 && z<1)) continue
      const height = tuftScale*(.35 + 1.6*random())
      for (let blade=0; blade<24; blade++) {
        const angle = random()*2*Math.PI
        const dx = Math.cos(angle), dz = Math.sin(angle)
        const reach = height*(.2+.55*random())
        const length = height*(.55+.45*random())
        const rootX=x+dx*.1*tuftScale,rootZ=z+dz*.1*tuftScale
        const base=ground(rootX,rootZ)-.035
        const width=tuftScale*(.009+random()*.018)
        const strip=[]
        for(let step=0;step<=5;step++) {
          const t=step/5, span=width*(1-t)
          const bx=rootX+(dx*reach+.24*tuftScale)*t*t
          const bz=rootZ+dz*reach*t*t
          const by=base+length*t-reach*.56*t*t
          strip.push([bx-dz*span,by,bz+dx*span],[bx+dz*span,by,bz-dx*span])
        }
        const hue=random()
        for(let n=0;n<10;n+=2) {
          for(const k of [n,n+1,n+2,n+1,n+3,n+2]) {
            stalks.push(...strip[k])
            color.setHSL(.095+.07*hue,.47,.21+.045*k).toArray(shades,shades.length)
          }
        }
      }
    }
    const grass = new T.BufferGeometry()
    grass.setAttribute('position',new T.Float32BufferAttribute(stalks,3))
    grass.setAttribute('color',new T.Float32BufferAttribute(shades,3))
    grass.computeVertexNormals()
    const tufts = new T.Mesh(grass,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
    tufts.castShadow = tufts.receiveShadow = true
    terrain.add(tufts)
    return terrain
  }
  return {ground,createMesh}
})()
if (typeof module !== 'undefined') module.exports = Sand
