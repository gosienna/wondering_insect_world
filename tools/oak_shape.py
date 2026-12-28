"""Metre-scale centre lines shared by Blender and the game. Y is height."""
import math, random

ROOTS = 12
BOUGHS = 26
SUBDIVISIONS = 4

def curved_limb(points, strength, variation, seed):
    """Bend in two planes and keep the end points and taper intact."""
    rng=random.Random(seed)
    x,y,z,_=points[0]
    dx=points[-1][0]-x
    dz=points[-1][2]-z
    span=math.hypot(dx,dz)
    amplitude=strength*span*(1+variation*rng.uniform(-1,1))
    side=rng.choice((-1,1))
    sway=rng.uniform(.065,.13)*side
    twist=rng.uniform(.032,.067)*rng.choice((-1,1))
    sag=rng.uniform(.03,.099)
    lift=rng.uniform(.022,.058)
    count=len(points)-1
    bent=list(points)
    for i in range(1,count):
        a,b,c,r=points[i]
        t=i/count
        bow=amplitude*(sway*math.sin(math.pi*t)+twist*math.sin(2*math.pi*t))
        # A small rise out of the collar, a dip under load, then an upturned tip.
        vertical=amplitude*(-sag*math.sin(math.pi*t)+lift*math.sin(2*math.pi*t))
        bent[i]=(a+bow*dz/span,max(1.8,b+vertical),c-bow*dx/span,r)
    return bent

def smooth_path(points):
    """Sample a Catmull-Rom spline through every attachment point."""
    result=[]
    for i,(a,b) in enumerate(zip(points,points[1:])):
        left=points[max(0,i-1)]
        right=points[min(i+2,len(points)-1)]
        result.append(a)
        for j in range(1,SUBDIVISIONS):
            t=j/SUBDIVISIONS
            xyz=[a[k]+.5*t*((b[k]-left[k])+t*((2*left[k]-5*a[k]+4*b[k]-right[k])
                  +t*(3*(a[k]-b[k])+right[k]-left[k]))) for k in range(3)]
            result.append((*xyz,a[3]+t*(b[3]-a[3])))
    return result+[points[-1]]


def profile(values,t):
    # Linear interpolation between the five controls avoids abrupt shelves.
    k=max(0,min(4,4*t))
    i=min(3,int(k))
    return values[i]+(k-i)*(values[i+1]-values[i])

def skeleton(diameter=6., roots=8., reach=18., angle=81., first=5., branches=BOUGHS, forks=2,
             leaders=1, spread=12., low=24., lower=20., middle=16., upper=11., top=6.,
             root_height=3.8, root_size=1., variation=.32, seed=72,
             curvature=1., bend_variation=.56, branch_seed=193):
    r=diameter/2
    trunk=[(0,-.5,0,r),(0,.9,0,r*.95),(.12,first,-.1,r*.815),
           (-.55,13,.24,r*.69),(.6,20,.32,r*.58),(-.8,27,.1,r*.49),
           (.3,34,-.6,r*.38),(-.45,40,.8,r*.29),(1,46,.4,r*.19),(.5,49.8,.1,.2)]
    if leaders>1:
        # A short common bole divides into several substantial axes. The first
        # path continues to the highest tip for game navigation and export.
        split=trunk[2]
        axes=[]
        for j in range(leaders):
            bearing=.92+math.tau*j/leaders+.16*math.sin(j*4)
            height=49.8 if j==0 else 44+3*math.sin(j*4.3)
            arm=[(*split[:3],r*.84/math.sqrt(leaders))]
            for k,(fraction,width) in enumerate(zip(
                    [.15,.32,.49,.65,.78,.9,1.],[.35,.61,.82,.92,1.,1.08,1.12])):
                a=bearing+.14*math.sin(k*1.8+j*2)
                d=spread*width*(.71 if j==0 else 1+.12*math.sin(5*j))
                arm.append((split[0]+d*math.sin(a),first+fraction*(height-first),
                            split[2]+d*math.cos(a),.2+(arm[0][3]-.2)*(1-fraction)**.84))
            axes.append((bearing,arm))
        trunk=trunk[:3]+axes[0][1][1:]
    yield 'Heartwood',trunk
    # Stable, independent variation per root. Start embedded in the bole,
    # flare through the bark, then taper to a buried tip beyond the drip ridge.
    for i in range(ROOTS):
        rng=random.Random(seed*ROOTS+i)
        def vary(scale=1):
            return 1+variation*scale*rng.uniform(-1,1)
        a=(i+.5*(vary() - 1))*math.tau/ROOTS
        height=min(first*.96,root_height*vary())
        size=root_size*(r/3)**.6*vary()
        root_reach=max(roots, r+2.5)
        length=r+(root_reach-r)*vary(.78)
        bend=.18*rng.uniform(-1,1)
        def radial(d,h,radius,b=0):
            return d*math.sin(a+b),h,d*math.cos(a+b),radius*size
        yield 'Root %02d'%i,[
            radial(.69*r,height,.25),
            radial(.855*r,.81*height,.49,.09*bend),
            radial(.959*r,.57*height,.74,.16*bend),
            radial(r+.13*(length-r),.31*height,.86,.28*bend),
            radial(r+.32*(length-r),.135*height,.72,.53*bend),
            radial(r+.55*(length-r),.045*height,.51,bend),
            radial(r+.79*(length-r),-.025,.29,.87*bend),
            radial(length,-.19,.13,1.23*bend)]
    if leaders>1:
        for j,(_,arm) in enumerate(axes[1:],1):
            yield 'Leader %02d'%j,arm
    for i in range(branches):
        t=i/(branches-1)
        y=first+(42-first)*t+.65*math.sin(i*2.1)
        parent=trunk
        if leaders>1:
            bearing,parent=axes[i%leaders]
            y=min(y,parent[-1][1]-1.5)
        p,q=next((p,q) for p,q in zip(parent,parent[1:]) if p[1]<=y<=q[1])
        x,z=[p[k]+(q[k]-p[k])*(y-p[1])/(q[1]-p[1]) for k in (0,2)]
        a=1.34+i*2.4+.14*math.sin(3*i)
        # Spread the lower crown, then shorten and lift the upper limbs.
        length=reach*(1-.57*t**2.7)*(.965+.055*math.sin(1.8*i))
        if leaders>1:
            band=i//leaders
            a=bearing+(-1 if band%2 else 1)*(.34+.72*abs(math.sin(1.8*i+.3)))
            length=profile((low,lower,middle,upper,top),(y-first)/(42-first))
            length*=.965+.055*math.sin(1.8*i)
        rise=min(48.7-y,length*math.tan(math.radians(90-angle+21*t*t)))
        bend=.16*math.cos(i*2.6)
        def limb(d,h,radius,b=0):
            return x+length*d*math.sin(a+b),y+rise*h,z+length*d*math.cos(a+b),radius*(1-.44*t)
        branch=[limb(0,0,.65),limb(.18,.22,.55),limb(.36,.29,.48,bend*.6),
                limb(.54,.36,.405,bend),limb(.71,.61,.32,bend*.76),
                limb(.86,.68,.25,bend*1.22),limb(1,1,.16,bend*1.38)]
        def curve(points,ordinal):
            return curved_limb(points,curvature,bend_variation,branch_seed*1000+i*3+ordinal)
        branch=curve(branch,0)
        yield 'Bough %02d'%i,smooth_path(branch)
        side=1 if i%2 else -1
        fork=[branch[2],limb(.51,.53,.33,side*.19),
              limb(.64,.74,.25,side*.31),limb(.78,1.06,.15,side*.48)]
        yield 'Fork %02d'%i,smooth_path(curve(fork,1))
        if forks>1:
            inner=[branch[1],limb(.29,.45,.30,-side*.33),
                   limb(.42,.65,.23,-side*.58),limb(.54,.92,.15,-side*.76)]
            yield 'Inner fork %02d'%i,smooth_path(curve(inner,2))
