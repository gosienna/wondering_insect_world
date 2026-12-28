"""Run from the Blender console. Builds a replayable oak in a separate scene."""
import bpy, math, random, runpy
from mathutils import Vector, Euler
from pathlib import Path
root=Path(__file__).resolve().parents[1]
shape=runpy.run_path(str(root/'tools/oak_shape.py'))
settings=globals().get('settings',{})
paths=list(shape['skeleton'](**settings))
win=bpy.context.window
scene=bpy.data.scenes.new('English oak • Spreading crown')
win.scene=scene
scene["spreading_oak"]=True
scene["generated_leaders"]=settings.get("leaders",1)
scene["generated_branches"]=settings.get('branches',shape['BOUGHS'])
scene["generated_forks"]=settings.get('forks',2)
for key,value in settings.items(): setattr(scene,'oak_'+key,value)
scene['oak_branches']=scene['generated_branches']
scene['oak_forks']=scene['generated_forks']
scene.frame_start=1
scene.frame_end=480
scene.render.fps=24
rng=random.Random(72)
collections=[]
for f,label in [(1,'01  Roots'),(58,'02  Trunk'),(150,'03  Boughs'),(236,'04  Forks'),(300,'05  Twigs'),(380,'06  Foliage')]:
    scene.timeline_markers.new(label,frame=f)
    c=bpy.data.collections.new(label)
    scene.collection.children.link(c)
    collections.append(c)
def material(name,color):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.roughness=.9
    return m
wood=material('Weathered oak',(.245,.135,.071))
greens=[material('Oak leaf %d'%i,col) for i,col in enumerate([(.09,.21,.032),(.17,.34,.048),(.33,.45,.071),(.12,.26,.043)])]
def shoot(name,pts,stage,start,end,main=False):
    data=bpy.data.curves.new(name,'CURVE')
    data.dimensions='3D'
    data.bevel_depth=1
    data.bevel_resolution=5 if main else 1
    data.use_fill_caps=True
    data.materials.append(wood)
    line=data.splines.new('POLY')
    line.points.add(len(pts)-1)
    for point,(pos,r) in zip(line.points,pts):
        point.co=(*pos,1)
        point.radius=r
    obj=bpy.data.objects.new(name,data)
    collections[stage].objects.link(obj)
    if main:
        obj['oak']=True
        obj['oak_path']=name
    else:
        obj['oak_anchor']=anchor
    for f,v in [(start,0),(end,1)]:
        data.bevel_factor_end=v
        data.keyframe_insert('bevel_factor_end',frame=f)
    return obj
# Build the climbable skeleton from exactly the same metre coordinates as the game.
ends=[]
for i,(name,path) in enumerate(paths):
    pts=[(Vector((x,-z,y)),r) for x,y,z,r in path]
    if i==0: shoot(name,pts,1,58,150,True)
    elif name.startswith('Leader'):
        shoot(name,pts,1,76,150,True)
        for k in (4,6,-1):
            ends.append((name+':'+str(k),pts[k][0],(pts[k][0]-pts[k-1][0]).normalized()))
    elif i<=shape['ROOTS']: shoot(name,pts,0,i*2,30+i*2,True)
    else:
        j=int(name.split()[-1])
        stage=2 if name.startswith('Bough') else 3
        f=(150 if stage==2 else 236)+int(42*j/scene["generated_branches"])
        shoot(name,pts,stage,f,f+36,True)
        for k in ([-1,3,5] if stage==2 else ([-1] if name.startswith('Inner') else [-1,2])):
            index=k*shape['SUBDIVISIONS'] if k>=0 else -1
            ends.append((name+':'+str(k),pts[index][0],(pts[index][0]-pts[index-1][0]).normalized()))
x,y,z,_=paths[0][1][8]
ends.append(('Heartwood:8',Vector((x,-z,y)),Vector((0,0,1))))
# Branchlets bend under their own weight and turn upward at the tips.
def wiggle(s):
    return Vector([rng.uniform(-s,s) for _ in range(3)])
clusters=[]
for i,(anchor,origin,axis) in enumerate(ends):
    for j in range(3):
        d=(axis*.55+wiggle(1)+Vector((0,0,.28))).normalized()
        d.z=min(d.z,max(.01,(49.8-origin.z)/6))
        length=rng.uniform(2.0,4.5)
        mid=origin+d*length*.48+wiggle(.37)
        tip=origin+d*length
        tip.z=min(49.8,tip.z)
        f=300+rng.randrange(22)
        shoot('Crown spray',[(origin,.142),(mid,.094),(tip,.042)],4,f,f+32)
        for k in range(4):
            base=mid.lerp(tip,k/3)
            end=base+d+wiggle(1.45)+Vector((0,0,.48))
            end.z=min(49.65,end.z)
            shoot('Twig',[(base,.053),(base.lerp(end,.48)+wiggle(.15),.031),(end,.009)],4,f+27,f+57)
            clusters.append((anchor,end))
# Folded lobed sprays are batched per crown, with keyframed growth at the tips.
for i,(anchor,center) in enumerate(clusters):
    verts=[];faces=[];colors=[]
    for _ in range(26):
        a=rng.random()*math.tau
        direction=Vector((math.cos(a),math.sin(a),rng.uniform(-.75,.85)))
        lateral=Vector((-math.sin(a),math.cos(a),rng.uniform(-.45,.45)))
        length=rng.uniform(.42,1.55)
        start=len(verts)
        tint=rng.randrange(4)
        for j,width in enumerate([0,.14,.095,.215,.16,.21,.11,.15,0]):
            rib=direction*(length*j/8)+Vector((0,0,.12*math.sin(j*.39)))
            for side in (-1,0,1):
                verts.append(rib+side*width*length*lateral+Vector((0,0,-abs(side)*width*.42)))
            if j:
                for k in (0,1):
                    b=start+3*(j-1)+k
                    faces.append((b,b+3,b+4,b+1))
                    colors.append(tint)
    mesh=bpy.data.meshes.new('Lobed sprays')
    mesh.from_pydata(verts,[],faces)
    for m in greens: mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',colors)
    ob=bpy.data.objects.new('Leaf fan %03d'%i,mesh)
    collections[5].objects.link(ob)
    ob.location=center
    ob["oak_anchor"]=anchor
    f=380+rng.randrange(48)
    for frame,s in [(f,0),(f+30,1)]:
        ob.scale=(s,s,s)
        ob.keyframe_insert('scale',frame=frame)
scene.frame_set(480)
runpy.run_path(str(root/'tools/oak_union.py'))
def show():
    for a in win.screen.areas:
        if a.type=='VIEW_3D':
            space=a.spaces.active
            space.shading.type='SOLID'
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_floor=False
            space.overlay.show_cursor=False
            rv=space.region_3d
            rv.view_rotation=Euler((math.radians(79),0,.41)).to_quaternion()
            rv.view_location=(0,0,25)
            rv.view_distance=78
            rv.view_perspective='ORTHO'
            a.tag_redraw()
    path=root/'assets/blender/english-oak-spreading.blend'
    if not path.exists(): bpy.ops.wm.save_as_mainfile(filepath=str(path),copy=True,compress=True)
    if bpy.app.background: return
    if globals().get("still"): return
    scene.frame_set(1)
    with bpy.context.temp_override(window=win):
        bpy.ops.screen.animation_play()
    return None
area=next(a for a in win.screen.areas if a.type=="CONSOLE") if not bpy.app.background and any(a.type=="CONSOLE" for a in win.screen.areas) else None
def viewport():
    if area: area.type="VIEW_3D"
    bpy.app.timers.register(show,first_interval=.5)
if globals().get('from_panel'): pass
elif bpy.app.background: show()
else: bpy.app.timers.register(viewport,first_interval=.5)
