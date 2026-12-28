"""Run in background Blender from the repo root. Re-export an edited oak with -- --export."""
import bpy, math, json, sys
from pathlib import Path
from mathutils import Vector
root = Path(__file__).resolve().parents[1] / 'assets'
def create(name, points):
    curve = bpy.data.curves.new(name,'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = 1
    curve.bevel_resolution = 6
    curve.use_fill_caps = True
    line = curve.splines.new('POLY')
    line.points.add(len(points)-1)
    for p,(x,y,z,r) in zip(line.points,points):
        p.co = x,-z,y,1
        p.radius = r
    obj = bpy.data.objects.new(name,curve)
    bpy.context.collection.objects.link(obj)
    obj['oak'] = True
if not globals().get('live_export') and '--export' not in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import runpy
    for name,points in runpy.run_path(str(root.parent/'tools/oak_shape.py'))['skeleton']():
        create(name,points)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'blender'/'english-oak.blend'))
paths=[]
bpy.ops.object.select_all(action='DESELECT')
for obj in sorted(bpy.context.scene.objects,key=lambda o: (o.get('oak_path',o.name)!='Heartwood',o.get('oak_path',o.name))):
    if obj.get('oak_union'): obj.select_set(True)
    if not obj.get('oak'): continue
    if not obj.get('oak_source'): obj.select_set(True)
    for spline in obj.data.splines:
        path=[]
        for p in spline.points:
            x,y,z=obj.matrix_world @ p.co.xyz
            path.append([round(v,5) for v in (x,z,-y,p.radius*obj.data.bevel_depth)])
        paths.append(path)
bpy.ops.export_scene.gltf(filepath=str(root/'english-oak.glb'),use_selection=True,export_apply=True,export_animations=False,export_current_frame=True)
(root/'oak-paths.js').write_text('const oakPaths = '+json.dumps(paths,indent=None)+'\nif(typeof module!=="undefined")module.exports=oakPaths\n')
