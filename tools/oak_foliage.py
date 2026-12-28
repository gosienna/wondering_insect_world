"""Build a shared Blender spray and export its geometry and card projections."""
import bpy
import json
import math
import random
from mathutils import Vector

def make_spray(materials, wood):
    rng = random.Random(812)
    vertices, faces, shades, shoots = [], [], [], []
    def face(indices, tint, shoot):
        faces.append(indices)
        shades.append(tint)
        shoots.append(shoot)
    for j in range(10):
        angle = j * 2.4
        axis = Vector((math.cos(angle), math.sin(angle), rng.uniform(-.45,.8))).normalized()
        side = Vector((-math.sin(angle), math.cos(angle), 0))
        length = rng.uniform(.65,1.35)
        lift = rng.uniform(-.60,.18)
        def point(t):
            return axis*length*t + Vector((0,0,lift*t*t))
        start = len(vertices)
        for row in range(4):
            t = row/3
            for k in range(4):
                radial = side*math.cos(k*math.pi/2) + axis.cross(side)*math.sin(k*math.pi/2)
                vertices.append(point(t)+radial*(.009-.007*t))
                if row:
                    a=start+(row-1)*4+k
                    b=start+(row-1)*4+(k+1)%4
                    face((a,b,b+4,a+4),4,j)
        # Single alternate nodes, more closely spaced towards the shoot tip.
        for k in range(44):
            t=1-(1-(k+.5)/44)**1.45
            segment=min(2,int(t*3))
            base=point(segment/3).lerp(point((segment+1)/3),t*3-segment)
            azimuth=angle+(-1)**k*rng.uniform(.7,1.9)
            # Art-directed pitch and roll. Most mature blades hang tip-down.
            pitch=math.radians(rng.triangular(-72,18,-34))
            direction=Vector((math.cos(azimuth)*math.cos(pitch),
                              math.sin(azimuth)*math.cos(pitch),math.sin(pitch)))
            across=Vector((-math.sin(azimuth),math.cos(azimuth),0))
            roll=math.radians(rng.uniform(-38,38))
            across=across*math.cos(roll)+direction.cross(across)*math.sin(roll)
            size=rng.uniform(.07,.20)
            stalk=rng.uniform(.004,.008)
            tint=rng.randrange(4)
            start=len(vertices)
            widths=(.009,.009,.12,.075,.18,.103,.22,.13,.24,.145,.21,.12,.13,0)
            for row,width in enumerate(widths):
                u=max(0,row-1)/(len(widths)-2)
                rib=base+direction*((stalk if row else 0)+size*u)
                rib.z+=size*.13*math.sin(math.pi*u)
                for edge in (-1,0,1):
                    v=rib+size*across*(edge*width)
                    v.z-=size*abs(edge)*width*.26
                    vertices.append(v)
                if row:
                    for col in range(2):
                        a=start+3*(row-1)+col
                        face((a,a+3,a+4,a+1),tint,j)
    mesh=bpy.data.meshes.new('Summer oak • ten leafy shoots')
    mesh.from_pydata(vertices,[],faces)
    for material in [*materials,wood]: mesh.materials.append(material)
    mesh.polygons.foreach_set('material_index',shades)
    attr=mesh.attributes.new('oak_shoot','INT','FACE')
    attr.data.foreach_set('value',shoots)
    return mesh

def export_foliage(scene, directory):
    fans=sorted((o for o in scene.objects if o.type=='MESH' and o.get('oak_anchor')),key=lambda o:o.name)
    prototype=next((o.data for o in fans if o.data.attributes.get('oak_shoot')),None)
    if prototype is None:
        wood=next(o.data.materials[0] for o in scene.objects if o.get('oak_path'))
        prototype=make_spray(list(fans[0].data.materials)[:4],wood)
    rng=random.Random(351)
    for o in fans:
        if o.data==prototype: continue
        old=o.data
        o.data=prototype
        o.rotation_euler.z=rng.random()*math.tau
        if old.users==0: bpy.data.meshes.remove(old)
    bpy.context.view_layer.update()
    prototype.calc_loop_triangles()
    # Convert local Blender coordinates to Three coordinates at 40 units/metre.
    pos=[[round(40*a,4) for a in (v.co.x,v.co.z,-v.co.y)] for v in prototype.vertices]
    tris=[[ *tri.vertices,tri.material_index,prototype.attributes['oak_shoot'].data[tri.polygon_index].value]
          for tri in prototype.loop_triangles]
    instances=[]
    for o in fans:
        x,y,z=o.matrix_world.translation
        instances.append([round(40*x,3),round(40*z,3),round(-40*y,3),round(o.rotation_euler.z,6)])
    palette=[list(m.diffuse_color[:3]) for m in prototype.materials]
    payload=dict(pos=pos,tris=tris,palette=palette,instances=instances)
    # Bake the shared three-axis cards offline with the project Python environment.
    import subprocess, tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        src=Path(tmp)/'foliage.json'
        src.write_text(json.dumps(payload))
        subprocess.run(['/usr/bin/python3',str(directory.parent/'tools/bake_oak_cards.py'),str(src),str(directory)],check=True)
    # Plain JS supports file:// playback and synchronous startup.
    (directory/'oak-foliage.js').write_text('const oakFoliage='+json.dumps(payload,separators=(',',':'))+'\n')
