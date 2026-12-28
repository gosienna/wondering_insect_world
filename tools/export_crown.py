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
for obj in scene.objects:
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
    else:
        # Keep each spray's silhouette and original placement at overview scale.
        for i in range(len(mesh.vertices)//27):
            color=mesh.materials[mesh.polygons[i*16].material_index].diffuse_color
            for k in (1,12,13,14,25): vertex(mesh.vertices[i*27+k],color)
            indices.extend(base+j for j in (0,1,2,0,2,3,1,4,2,2,4,3))
            base+=5
    ob.to_mesh_clear()
with open(Path(__file__).resolve().parents[1]/'assets/oak-crown.js','w') as out:
    out.write('const oakMesh = [\n')
    for data in (points,colors,indices):out.write("'"+base64.b64encode(data.tobytes()).decode()+"',\n")
    out.write(']\n')
print(len(points)//3,len(indices)//3)
