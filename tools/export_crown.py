"""Export the visible growth study at maturity to a compact offline Three.js mesh."""
import bpy,base64,array
from pathlib import Path
scene=bpy.context.window.scene
bpy.context.window.scene=scene
scene.frame_set(480)
graph=bpy.context.evaluated_depsgraph_get()
points=array.array('h')
colors=array.array('B')
indices=array.array('I')
import runpy
root=Path(__file__).resolve().parents[1]
runpy.run_path(str(root/'tools/oak_foliage.py'))['export_foliage'](scene,root/'assets')
graph=bpy.context.evaluated_depsgraph_get()
for obj in scene.objects:
    if obj.type=='MESH' and obj.get('oak_anchor'): continue
    if obj.get('oak_source'): continue
    if not obj.get('oak_union') and scene.get('spreading_oak') and not (obj.get('oak') or obj.get('oak_anchor')): continue
    ob=obj.evaluated_get(graph)
    mesh=ob.to_mesh()
    base=len(points)//3
    def vertex(v,color):
        x,y,z=ob.matrix_world @ v.co
        points.extend(round(a*600) for a in (x,z,-y))
        colors.extend(round(a*255) for a in color[:3])
    if obj.type=='CURVE' or obj.get('oak_union'):
        for v in mesh.vertices: vertex(v,mesh.materials[0].diffuse_color)
        mesh.calc_loop_triangles()
        for t in mesh.loop_triangles: indices.extend(base+i for i in t.vertices)
    ob.to_mesh_clear()
with open(Path(__file__).resolve().parents[1]/'assets/oak-crown.js','w') as out:
    out.write('const oakMesh = [\n')
    for data in (points,colors,indices):out.write("'"+base64.b64encode(data.tobytes()).decode()+"',\n")
    out.write(']\n')
print(len(points)//3,len(indices)//3)
