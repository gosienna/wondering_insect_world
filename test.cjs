global.THREE=require('./vendor/three.min.js')
const {Walker,ground:bark}=require('./gait.js'),assert=require('node:assert')
const sand=require('./sand.js').ground
for(const species of ["stag","unicorn"]) for(const [habitat,ground] of Object.entries({bark,sand})){
  for(const heading of [0,Math.PI/2,-Math.PI/2,Math.PI,2*Math.PI+.1]){
    const w=new Walker(0,ground,species)
    for(let i=0;i<480;i++)w.walkToward(1/120,heading)
    assert(Math.cos(w.yaw-heading)>.9999)
    assert(-w.p.x*Math.sin(heading)-w.p.z*Math.cos(heading)>2)
    assert(Math.abs(w.p.x*Math.cos(heading)-w.p.z*Math.sin(heading))<.08)
  }
  let max=0, slips=0
  for(let seed=1;seed<=12;seed++){
    const w=new Walker(seed*.52,ground,species)
    for(let i=0;i<3600;i++){
      const prev=w.legs.map(l=>l.foot.clone())
      w.tick(1/120,i<1500?1:i<2400?-1:0,i<500||i>3000?0:Math.sign(Math.sin(i/190+seed)))
      let fixed=0
      w.legs.forEach(({hip,foot,joint,reference,ankle,tip},j)=>{
        const clearance=foot.y-ground(foot.x,foot.z)
        assert(clearance>=-1e-7)
        assert(tip.y>=ground(tip.x,tip.z)-1e-7)
        assert(Math.abs(foot.distanceTo(tip)-reference.claw.length())<1e-6)
        if(foot.equals(prev[j])&&clearance<1e-6)fixed++
        max=Math.max(max,hip.distanceTo(foot))
        assert(Math.abs(foot.distanceTo(ankle)-reference.toe.length())<1e-6)
        if(Math.abs(joint.distanceTo(ankle)-reference.lowerLength)>1e-6||Math.abs(joint.distanceTo(hip)-reference.upperLength)>1e-6)slips++
      })
      assert(fixed>=3)
    }
    assert(!w.walking)
  }
  console.log({species,habitat,max,slips});assert.equal(slips,0)
}
