"""Fuse the mature bole, stems and roots while retaining editable growth curves."""
import bpy
scene=bpy.context.window.scene
sources=[o for o in scene.objects if o.get('oak_path','').startswith(('Root ','Leader ','Heartwood'))]
# By frame 160 all these curves have reached their mature shape.
scene.frame_set(160)
graph=bpy.context.evaluated_depsgraph_get()
verts,faces=[],[]
for obj in sources:
    evaluated=obj.evaluated_get(graph)
    source=evaluated.to_mesh()
    start=len(verts)
    verts.extend(obj.matrix_world @ v.co for v in source.vertices)
    faces.extend(tuple(start+i for i in face.vertices) for face in source.polygons)
    evaluated.to_mesh_clear()
mesh=bpy.data.meshes.new('Oak union • volume')
mesh.from_pydata(verts,[],faces)
mesh.update()
mesh.materials.append(sources[0].data.materials[0])
merged=next((o for o in scene.objects if o.get('oak_union')),None)
if merged:
    old=merged.data
    merged.data=mesh
    if not old.users: bpy.data.meshes.remove(old)
else:
    merged=bpy.data.objects.new('Oak • fused buttress roots and trunk',mesh)
    merged['oak_union']=True
    scene.collection.objects.link(merged)
    for obj in sources: obj['oak_source']=True
    for obj in sources+[merged]:
        for frame in (160,161):
            hide=(obj==merged)==(frame==160)
            obj.hide_viewport=obj.hide_render=hide
            for prop in ('hide_viewport','hide_render'):
                obj.keyframe_insert(prop,frame=frame)
merged.modifiers.clear()
volume=merged.modifiers.new('Fuse intersections','REMESH')
volume.mode='VOXEL'
volume.voxel_size=.095
volume.use_smooth_shade=True
smooth=merged.modifiers.new('Soften root collars','SMOOTH')
smooth.factor=.82
smooth.iterations=9
reduce=merged.modifiers.new('Game resolution','DECIMATE')
reduce.ratio=.072
scene.frame_set(480)
# Bake the evaluated surface and remove isolated voxels left in fork creases.
import bmesh
graph=bpy.context.evaluated_depsgraph_get()
finished=bpy.data.meshes.new_from_object(merged.evaluated_get(graph))
bm=bmesh.new()
bm.from_mesh(finished)
seen=set()
islands=[]
for vertex in bm.verts:
    if vertex in seen: continue
    queue=[vertex]
    seen.add(vertex)
    component=[]
    while queue:
        v=queue.pop()
        component.append(v)
        for edge in v.link_edges:
            other=edge.other_vert(v)
            if other not in seen:
                seen.add(other)
                queue.append(other)
    islands.append(component)
for component in sorted(islands,key=len,reverse=True)[1:]:
    if len(component)>50: raise ValueError('Disconnected root or leader in oak')
    bmesh.ops.delete(bm,geom=component,context='VERTS')
bm.to_mesh(finished)
bm.free()
merged.modifiers.clear()
merged.data=finished
if not mesh.users: bpy.data.meshes.remove(mesh)
