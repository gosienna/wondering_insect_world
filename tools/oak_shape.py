"""Metre-scale centre lines shared by Blender and the game. Y is height."""
import math, random

ROOTS = 12
BOUGHS = 48
SUBDIVISIONS = 4
# Metres of outer wood per leafy branchlet, in the shaded base and sunlit top.
LEAF_SPACING = 5.5, 1.6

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


def distances(path):
    total=[0]
    for a,b in zip(path,path[1:]): total.append(total[-1]+math.dist(a[:3],b[:3]))
    return total

def clear_of(path,stems):
    """True when a side branch stays outside every main stem."""
    for x,y,z,r in path[2:]:
        for stem in stems:
            for p,q in zip(stem,stem[1:]):
                if not p[1]<=y<=q[1]: continue
                t=(y-p[1])/(q[1]-p[1])
                gap=math.hypot(x-p[0]-t*(q[0]-p[0]),z-p[2]-t*(q[2]-p[2]))
                if gap<p[3]+t*(q[3]-p[3])+r+.25: return False
    return True

def grow(label,path,radius,spacing,curvature,variation,seed,stems,depth=0):
    """Fork at regular distances, then repeat on side branches over six metres.

    Side branches alternate, shorten toward the tip, and start beyond the shaded
    base. Cross-sections are shared at each fork (Leonardo's rule).
    """
    rng=random.Random(seed)
    along=distances(path)
    length=along[-1]
    start=.25 if depth==0 else .32
    usable=length*(.93-start)
    count=max(1,round(usable/spacing)) if depth==0 or length>6 else 0
    side=rng.choice((-1,1))
    forks=[]
    for j in range(count):
        at=length*start+(j+rng.uniform(.25,.75))*usable/count
        k=min(range(1,len(path)-1),key=lambda k:abs(along[k]-at))
        x,y,z,_=path[k]
        dx,dy,dz=[b-a for a,b in zip(path[k-1][:3],path[k+1][:3])]
        heading=math.atan2(dx,dz)
        slope=math.atan2(dy,math.hypot(dx,dz))
        reach=min(11.,max(1.6,length*(.06+.5*(1-along[k]/length))*rng.uniform(.82,1.18)))
        turn=math.radians(rng.uniform(38,62))
        lift=.6*slope+math.radians(rng.uniform(3,17))
        def limb(way):
            points=[(x,y,z,0)]
            for _ in range(3):
                n=len(points)
                a=heading+way*(turn-.13*(n-1))
                pitch=lift+.09*(n-1)
                px,py,pz,_=points[-1]
                d=reach/3
                points.append((px+d*math.cos(pitch)*math.sin(a),min(48.9,max(2.4,py+d*math.sin(pitch))),
                               pz+d*math.cos(pitch)*math.cos(a),0))
            return smooth_path(curved_limb(points,curvature,variation,seed*31+j))
        for way in (side,-side):
            shape=limb(way)
            if clear_of(shape,stems):
                forks.append((k,reach,shape))
                break
        side=-side
    own=(.3*length)**1.3
    total=own+sum(reach**1.3 for _,reach,_ in forks)
    tip=.09 if depth==0 else .06
    sized=[]
    for k,(x,y,z,_) in enumerate(path):
        beyond=own*(1-.8*along[k]/length)+sum(reach**1.3 for at,reach,_ in forks if at>=k)
        sized.append((x,y,z,max(tip,radius*math.sqrt(beyond/total))))
    yield ('Bough ','Fork ','Offshoot ')[depth]+label,sized
    for j,(k,reach,shape) in enumerate(forks):
        width=max(.1,min(.85*sized[k][3],radius*math.sqrt(reach**1.3/total)))
        yield from grow('%s.%02d'%(label,j),shape,width,spacing,curvature,variation,
                        seed*37+j+1,stems,depth+1)

def leafy_points(name,path,spacing=LEAF_SPACING):
    """Indices for evenly spaced leafy branchlets on the outer wood, tip included."""
    shade,sun=spacing
    light=max(0,min(1,(path[-1][1]-6)/34))
    spacing=shade+(sun-shade)*light
    along=distances(path)
    bare={'Bough':.38,'Fork':.3,'Offshoot':.2}[name.split()[0]]*along[-1]
    count=max(6 if name.startswith('Bough') else 1,round((along[-1]-bare)/spacing))
    marks=[along[-1]-j*(along[-1]-bare)/count for j in range(count)]
    return [min(range(1,len(path)),key=lambda k:abs(along[k]-at)) for at in marks]

def profile(values,t):
    # Linear interpolation between the reach controls avoids abrupt shelves.
    last=len(values)-1
    k=max(0,min(last,last*t))
    i=min(last-1,int(k))
    return values[i]+(k-i)*(values[i+1]-values[i])

def skeleton(diameter=6., roots=8., reach=18., angle=81., first=5., branches=BOUGHS, fork_spacing=4.5,
             leaders=1, inward=5, spread=12., low=35., lower=30., lower_middle=25., middle=20.,
             upper_middle=15., upper=5., top=2.,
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
    stems=[arm for _,arm in axes] if leaders>1 else [trunk]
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
            band,stem=divmod(i,leaders)
            # One bough in every `inward` crosses the middle of the crown. The
            # stems take turns, so these boughs are spread evenly over the height.
            offset=math.hypot(x-split[0],z-split[2])
            turn=band+stem
            crosses=inward and turn%inward==inward-1 and offset>4
            order=band-(turn//inward-stem//inward if inward else 0)
            a=bearing+(-1 if order%2 else 1)*(.34+.72*abs(math.sin(1.8*i+.3)))
            length=profile((low,lower,lower_middle,middle,upper_middle,upper,top),(y-first)/(42-first))
            length*=.965+.055*math.sin(1.8*i)
            if crosses:
                # Aim beside the axis so the limb misses the opposite stem.
                a=math.atan2(split[0]-x,split[2]-z)+(-1 if turn//inward%2 else 1)*(.2+.25*abs(math.sin(2.3*i)))
                length=max(5.,offset*(1.12+.16*math.sin(1.7*i)))
        rise=min(48.7-y,length*math.tan(math.radians(90-angle+21*t*t)))
        bend=.16*math.cos(i*2.6)
        def limb(d,h,radius,b=0):
            return x+length*d*math.sin(a+b),y+rise*h,z+length*d*math.cos(a+b),radius*(1-.44*t)
        branch=[limb(0,0,.65),limb(.18,.22,.55),limb(.36,.29,.48,bend*.6),
                limb(.54,.36,.405,bend),limb(.71,.61,.32,bend*.76),
                limb(.86,.68,.25,bend*1.22),limb(1,1,.16,bend*1.38)]
        def curve(points,ordinal):
            return curved_limb(points,curvature,bend_variation,branch_seed*1000+i*3+ordinal)
        branch=smooth_path(curve(branch,0))
        yield from grow('%02d'%i,branch,branch[0][3],fork_spacing,curvature,bend_variation,
                        branch_seed*1000+i,stems)
