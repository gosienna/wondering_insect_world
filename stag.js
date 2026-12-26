// Model coordinates are right, forward, height. Convert to the game's Y-up frame.
function createStag(THREE) {
  const point = (x, y, z) => new THREE.Vector3(x, z, -y)
  function group(name, parent) {
    const object = new THREE.Group()
    object.name = name
    parent?.add(object)
    return object
  }
  const body = group('Stag')
  const feelers = []
  const limbs = []
  function lacquer(name, color, roughness, metalness = .18) {
    const material = new THREE.MeshPhysicalMaterial({
      name, color, roughness, metalness, clearcoat: .32, clearcoatRoughness: .24
    })
    if (name !== 'Jet') {
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 shellPosition;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n shellPosition = position;')
        shader.fragmentShader = 'varying vec3 shellPosition;\n' + shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            vec3 cell = fract(floor(shellPosition * 195.0) * vec3(.1031,.1030,.0973));
            cell += dot(cell,cell.yzx+33.33);
            float grain = fract((cell.x+cell.y)*cell.z);
            roughnessFactor += (grain-.5)*.135;
            diffuseColor.rgb *= .89 + .22*grain;`)
      }
    }
    return material
  }
  const cuticle = lacquer('Obsidian', 0x241e23, .32)
  // The photo atlas has two columns: elytra / thorax, then head / mandibles.
  const shellFinish = new THREE.MeshPhysicalMaterial({
    name:'Stag cuticle', metalness:.12, clearcoat:.19, clearcoatRoughness:.32
  })
  if (typeof document !== 'undefined') {
    const loader = new THREE.TextureLoader()
    shellFinish.map = loader.load(stagMaps.base)
    shellFinish.map.colorSpace = THREE.SRGBColorSpace
    shellFinish.normalMap = loader.load(stagMaps.normal)
    shellFinish.roughnessMap = loader.load(stagMaps.rough)
    for (const texture of [shellFinish.map,shellFinish.normalMap,shellFinish.roughnessMap]) {
      texture.anisotropy = 4
    }
  }

  function unwrap(geometry, stride, rows, tile) {
    // Split only the underside seam. Keep shared normals along that cut.
    const uv = []
    const positions = Array.from(geometry.attributes.position.array)
    const normals = Array.from(geometry.attributes.normal.array)
    const seam = 3 * stride / 4
    function appendUV(row, fraction) {
      const u = .02 + .96 * fraction
      const v = .02 + .96 * row / (rows - 1)
      uv.push((tile % 2 + u)/2, 1 - (Math.floor(tile/2) + v)/2)
    }
    for (let row=0; row<rows; row++) {
      for (let j=0; j<stride; j++) appendUV(row, ((j+stride-seam)%stride)/stride)
      const start = 3 * (row*stride + seam)
      positions.push(...positions.slice(start,start+3))
      normals.push(...normals.slice(start,start+3))
    }
    for (let row=0; row<rows; row++) appendUV(row,1)
    const indices = geometry.index.array
    for (let i=0; i<indices.length; i+=3) {
      const triangle = indices.subarray(i,i+3)
      if (!triangle.some(index => index%stride === seam-1)) continue
      for (let k=0; k<3; k++) {
        if (triangle[k]%stride === seam) triangle[k] = rows*stride + Math.floor(triangle[k]/stride)
      }
    }
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  }

  const wine = lacquer('Ox blood', 0x53292a, .36, .26)
  const amber = lacquer('Amber femur', 0x833b1b, .33)
  const eye = lacquer('Jet', 0x100e14, .13)
  const rim = lacquer('Burnished edge', 0x824436, .32)
  function add(parent, name, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function oval(parent, name, material, center, x, y, z) {
    const geometry = new THREE.SphereGeometry(1, 20, 12).scale(x, z, y)
    const mesh = add(parent, name, geometry, material)
    mesh.position.copy(point(...center))
    return mesh
  }
  // Closed rings with shared vertices keep the highlights continuous.
  function surface(parent, name, material, rings, reverse = false) {
    const vertices = rings.flatMap(ring => ring.flatMap(p => p.toArray()))
    const stride = rings[0].length
    const indices = []
    for (let row = 1; row < rings.length; row++) {
      for (let j = 0; j < stride; j++) {
        const a = (row - 1) * stride + j
        const b = (row - 1) * stride + (j + 1) % stride
        indices.push(a, b, a + stride, b, b + stride, a + stride)
      }
    }
    const end = (rings.length - 1) * stride
    for (let i = 1; i < stride - 1; i++) {
      indices.push(0, i + 1, i, end, end + i, end + i + 1)
    }
    if (reverse) indices.reverse()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    if (material === shellFinish) {
      const tile = {Elytron:0, Pronotum:1, Head:2, Mandible:3}[name.split('.')[0]]
      unwrap(geometry, stride, rings.length, tile)
    }
    return add(parent, name, geometry, material)
  }
  function sweep(parent, name, material, controls, sides = 10, flat = 1) {
    const path = new THREE.CatmullRomCurve3(controls.map(p => point(...p)))
    const steps = (controls.length - 1) * 3
    let axis = point(0, 0, 1)
    const rings = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const center = path.getPoint(t)
      const tangent = path.getTangent(t)
      if (Math.abs(tangent.dot(axis)) > .999) axis = point(1, 0, 0)
      const across = axis.clone().cross(tangent).normalize()
      axis = tangent.clone().cross(across).normalize()
      const k = Math.min(Math.floor(i / 3), controls.length - 2)
      const radius = THREE.MathUtils.lerp(controls[k][3], controls[k+1][3], i / 3 - k)
      rings.push(Array.from({length:sides}, (_, j) => {
        const angle = j * Math.PI * 2 / sides
        return center.clone().addScaledVector(across, radius * Math.cos(angle))
          .addScaledVector(axis, radius * flat * Math.sin(angle))
      }))
    }
    return surface(parent, name, material, rings)
  }
  // Cross sections follow the long axis of the supplied point cloud.
  // Each station gives forward distance, half width, lower and upper surfaces.
  function shell(name, material, stations, power, side = 0) {
    const curve = column => new THREE.CatmullRomCurve3(
      stations.map((s,i) => new THREE.Vector3(i, s[column], 0)), false, 'catmullrom', .42)
    const profiles = [0,1,2,3].map(curve)
    const signedPower = x => Math.sign(x) * Math.abs(x) ** power
    const rings = Array.from({length: (stations.length - 1) * 4 + 1}, (_, i) => {
      const [y,width,base,top] = profiles.map(c => c.getPoint(i / ((stations.length-1)*4)).y)
      return Array.from({length:64}, (_, j) => {
        const a = j * Math.PI / 32
        const u = signedPower(Math.cos(a))
        const v = signedPower(Math.sin(a))
        let x = width * u
        let z = base + (top-base) * (v+1)/2
        if (side) {
          const fraction = (1+u)/2
          x = side * (.002 + width * fraction)
          const dome = Math.sqrt(Math.max(0,1-fraction**2))
          const seam = Math.min(1,Math.sqrt(fraction*50))
          const fluting = .0013 * Math.sin(fraction*61) * dome
          z = base + (top-base) * dome * (v > 0 ? .82+.18*seam : .82-.82*seam) + fluting
        }
        return point(x,y,z)
      })
    })
    return surface(body,name,material,rings,side >= 0)
  }
  oval(body,'Abdomen',cuticle,[0,-.413,-.021],.316,.435,.185)
  oval(body,'Sternum',cuticle,[0,.11,-.024],.277,.407,.136)
  shell('Pronotum',shellFinish,[
    [-.103,.244,.006,.117],[-.072,.302,-.056,.177],[.009,.329,-.079,.199],
    [.15,.32,-.084,.194],[.213,.29,-.062,.159],[.236,.23,-.024,.123]
  ],.72)
  shell('Head',shellFinish,[
    [.215,.187,-.053,.098],[.255,.248,-.093,.152],[.317,.292,-.106,.163],
    [.393,.274,-.114,.139],[.495,.257,-.085,.12],[.539,.216,-.04,.073]
  ],.56)
  for (const side of [-1,1]) {
    const suffix = side < 0 ? '.L' : '.R'
    shell('Elytron'+suffix,shellFinish,[
      [-.862,.012,-.023,.006],[-.837,.119,-.038,.058],[-.773,.224,-.048,.118],
      [-.658,.297,-.048,.171],[-.46,.333,-.05,.211],[-.23,.326,-.041,.211],
      [-.147,.312,-.022,.195],[-.111,.282,.007,.176],[-.099,.229,.039,.145]
    ],.94,side)
    const mirror = points => points.map(([x,...rest]) => [side*x,...rest])
    const detail = (name,m,p,n=10,flat=1) => sweep(body,name+suffix,m,mirror(p),n,flat)
    detail('Pronotal rim',rim,[[.23,-.078,.122,.006],[.306,-.04,.111,.009],[.326,.056,.094,.008],[.305,.186,.094,.009],[.26,.211,.117,.003]])
    oval(body,'Compound eye'+suffix,eye,[side*.272,.386,.013],.041,.063,.046)
    detail('Canthus',cuticle,[[.274,.319,.046,.023],[.307,.384,.024,.013],[.301,.432,.012,.002]])
    detail('Mandible',shellFinish,[
      [.152,.46,.005,.083],[.194,.568,.01,.076],[.247,.765,.014,.054],
      [.266,.959,.043,.043],[.252,1.126,.099,.031],[.199,1.265,.162,.019],
      [.095,1.344,.216,.002]
    ],24,.86)
    detail('Fork',wine,[[.264,.975,.049,.037],[.222,1.018,.058,.024],[.116,1.049,.073,.002]])
    for(const [y,x,z,size] of [[.735,.24,.014,.03],[.807,.254,.02,.023],[.869,.262,.028,.018],[1.122,.252,.099,.05],[1.221,.222,.143,.045]]) {
      detail('Serration',cuticle,[[x-.016,y,z,.016],[x-.042-size,y+.028,z+.003,.001]],8)
    }
    detail('Palp',cuticle,[[.066,.505,-.026,.022],[.045,.577,-.03,.015],[.063,.622,-.007,.006],[.053,.655,.003,.001]])
    const antenna = group('Antenna'+suffix,body)
    antenna.position.copy(point(side*.247,.44,-.016))
    feelers.push(antenna)
    sweep(antenna,'Scape',cuticle,mirror([[0,0,0,.014],[.19,.067,.048,.009],[.283,.117,.089,.013],[.367,.225,.108,.008],[.408,.304,.107,.012]]))
    for(let i=0;i<4;i++){
      const x=.374+.011*i,y=.241+.021*i
      sweep(antenna,'Lamella',cuticle,mirror([[x,y,.108,.01],[x-.029,y+.018,.115,.008],[x-.046,y+.022,.128,.002]]),8)
    }
    for (const row of [-1,0,1]) {
      const name = ['Front','Middle','Rear'][row+1]+suffix
      const thigh = group('Femur '+name)
      const shin = group('Tibia '+name)
      const foot = group('Tarsus '+name)
      const toes = group('Ankle '+name)
      // Limb-local +Y in Three.js follows the line between solver joints.
      sweep(thigh,'Femur',cuticle,[[0,0,0,.037],[0,0,.09,.049],[0,0,.28,.041],[0,0,.438,.025],[0,0,.49,.03]],12)
      sweep(thigh,'Chestnut marking',amber,[[0,0,.104,.049],[0,0,.186,.048],[0,0,.287,.042],[0,0,.36,.034]],12)
      oval(shin,'Knee',cuticle,[0,0,0],.034,.034,.034)
      sweep(shin,'Tibia',cuticle,[[0,0,0,.022],[.012,0,.14,.019],[.013,0,.35,.024],[0,0,.457,.032],[0,0,.48,.019]],12)
      for(const h of [.27,.356,.423,.46]){
        sweep(shin,'Spur',cuticle,[[.014,0,h,.012],[.054,0,h+.036,.001]],7)
      }
      for(let i=0;i<4;i++){
        const start=i*.037
        sweep(toes,'Tarsomere',cuticle,[[0,0,start,.012],[0,0,start+.032,.017],[0,0,start+.04,.009]],8)
      }
      for(const fork of [-1,1]){
        // Keep the root at the tarsus and hook the pointed end down to the bark.
        sweep(foot,'Claw',cuticle,[
          [0,0,.006,.013],
          [side*.032,fork*.009,.043,.011],
          [side*.059,fork*.014,.034,.009],
          [side*.083,fork*.023,.015,.005],
          [side*.076,fork*.029,.001,.001]
        ],8)
      }
      limbs.push({thigh,shin,toes,foot})
    }
  }
  return {body,feelers,limbs}
}

function poseStagLeg(part, leg) {
  function connect(segment, start, end, length) {
    const direction = end.clone().sub(start)
    segment.position.copy(start)
    segment.scale.y = direction.length() / length
    segment.quaternion.setFromUnitVectors(segment.up, direction.normalize())
  }
  connect(part.thigh, leg.hip, leg.joint, .49)
  connect(part.shin, leg.joint, leg.ankle, .48)
  connect(part.toes, leg.ankle, leg.foot, .151)

  // Rotate around vertical first so the paired hooks keep their downward curl.
  const target = leg.tip.clone().sub(leg.foot)
  const horizontal = Math.sqrt(target.lengthSq() - .001**2)
  const yaw = Math.atan2(-leg.side*target.z, leg.side*target.x)
  part.foot.position.copy(leg.foot)
  part.foot.scale.x = horizontal / .076
  part.foot.quaternion.setFromAxisAngle(part.foot.up, yaw)
  const source = new THREE.Vector3(leg.side*horizontal,.001,0).applyQuaternion(part.foot.quaternion)
  const tilt = new THREE.Quaternion().setFromUnitVectors(source.normalize(),target.normalize())
  part.foot.quaternion.premultiply(tilt)
}
if (typeof module !== 'undefined') module.exports = {createStag,poseStagLeg}
