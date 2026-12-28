"""Run this project script to restore the Oak sidebar after restarting Blender."""
import bpy, runpy
from pathlib import Path
from mathutils import Vector
tools=Path(__file__).resolve().parent
generator=runpy.run_path(str(tools/'oak_shape.py'))
shape=generator['skeleton']
controls=[
    ('diameter','Base diameter (m)',6.,2.,9.),
    ('roots','Root reach (m)',8.,5.,13.),
    ('root_height','Root rise (m)',3.8,1.,6.),
    ('root_size','Root thickness',1.,.65,1.5),
    ('variation','Root variation',.32,0.,.5),
    ('reach','Branch reach (m)',18.,12.,24.),
    ('curvature','Branch curvature',1.,0.,1.6),
    ('bend_variation','Bend variation',.56,0.,.9),
    ('angle','Lower angle from vertical (°)',81.,68.,87.),
    ('first','First branch (m)',5.,3.,8.)]

controls.extend([
    ('spread','Leader spread (m)',12.,5.,18.),
    ('low','Base reach (m)',24.,6.,32.),
    ('lower','Lower reach (m)',20.,5.,30.),
    ('middle','Middle reach (m)',16.,4.,28.),
    ('upper','Upper reach (m)',11.,3.,24.),
    ('top','Top reach (m)',6.,2.,18.)])

class OAK_OT_rebuild(bpy.types.Operator):
    bl_idname='oak.rebuild'
    bl_label='Regenerate shape'
    bl_description='Replace main curve control points with the panel settings. Undo to restore manual edits'
    bl_options={'REGISTER','UNDO'}
    def execute(self,context):
        scene=context.scene
        settings={key:getattr(scene,'oak_'+key) for key,*_ in controls}
        settings.update(branch_seed=scene.oak_branch_seed,seed=scene.oak_seed,leaders=scene.oak_leaders,branches=scene.oak_branches,forks=scene.oak_forks)
        if (scene.oak_leaders!=scene.get("generated_leaders",1) or
                scene.oak_branches!=scene.get('generated_branches',12) or
                scene.oak_forks!=scene.get('generated_forks',1)):
            # Keep the current arrangement for comparison when topology changes.
            study=runpy.run_path(str(tools/'live_oak.py'),
                   init_globals={'settings':settings,'from_panel':True})
            study['scene'].name='English oak • %d leaders'%scene.oak_leaders
            self.report({'INFO'},'New branch layout created in a separate scene.')
            return {'FINISHED'}
        paths=dict(shape(**settings))
        curves={o['oak_path']:o for o in scene.objects if 'oak_path' in o}
        # Old trees store one point per attachment. Keep those logical indices
        # for foliage, even after adding intermediate points for smooth bends.
        old_points={}
        for key,obj in curves.items():
            pts=obj.data.splines[0].points
            if key.startswith(('Bough ','Fork ','Inner fork ')) and len(pts) in (4,7) and key in paths:
                old_points[key]=[obj.matrix_world @ point.co.xyz for point in pts]
                pts.add(len(paths[key])-len(pts))
            if key.startswith('Root ') and len(obj.data.splines[0].points)==5:
                obj.data.splines[0].points.add(3)
        if set(curves)!=set(paths) or any(len(curves[k].data.splines[0].points)!=len(v) for k,v in paths.items()):
            self.report({'ERROR'},'Curve count changed. Export your manual changes instead.')
            return {'CANCELLED'}
        delta={}
        for key,path in paths.items():
            obj=curves[key]
            for i,(point,(x,y,z,r)) in enumerate(zip(obj.data.splines[0].points,path)):
                new=Vector((x,-z,y))
                stride=generator['SUBDIVISIONS'] if key.startswith(('Bough ','Fork ','Inner fork ')) else 1
                if i%stride==0:
                    k=i//stride
                    old=old_points[key][k] if key in old_points else obj.matrix_world @ point.co.xyz
                    delta[key+':'+str(k)]=new-old
                point.co=(*(obj.matrix_world.inverted() @ new),1)
                point.radius=r
            delta[key+':-1']=delta[key+':'+str((len(path)-1)//stride)]
        for obj in scene.objects:
            if obj.get('oak_anchor'): obj.location+=delta[obj['oak_anchor']]
        scene.frame_set(480)
        runpy.run_path(str(tools/'oak_union.py'))
        return {'FINISHED'}

class OAK_OT_export(bpy.types.Operator):
    bl_idname='oak.export_game'
    bl_label='Export to game'
    bl_description='Update the mature oak mesh and collision paths in the local game'
    def execute(self,context):
        context.scene.frame_set(480)
        runpy.run_path(str(tools/'oak_union.py'))
        runpy.run_path(str(tools/'oak.py'),init_globals={'live_export':True})
        runpy.run_path(str(tools/'export_crown.py'))
        bpy.ops.object.select_all(action='DESELECT')
        self.report({'INFO'},'Oak exported. Reload the game.')
        return {'FINISHED'}

class OAK_PT_shape(bpy.types.Panel):
    bl_label='English oak'
    bl_idname='OAK_PT_shape'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='Oak'
    @classmethod
    def poll(cls,context):
        return context.scene.get('spreading_oak',False)
    def draw(self,context):
        layout=self.layout
        layout.prop(context.scene,'oak_leaders',slider=True)
        for key,*_ in controls:
            if key=='reach' and context.scene.oak_leaders>1: continue
            if key=='spread' and context.scene.oak_leaders==1: break
            if key=='low': layout.label(text='Horizontal reach by height')
            layout.prop(context.scene,'oak_'+key,slider=True)
            if key=='bend_variation': layout.prop(context.scene,'oak_branch_seed')
            if key=='variation': layout.prop(context.scene,'oak_seed')
        layout.prop(context.scene,'oak_branches',slider=True)
        layout.prop(context.scene,'oak_forks',slider=True)
        layout.label(text='New counts create a separate scene.')
        layout.label(text='Same counts reset curve edits.')
        layout.operator('oak.rebuild')
        layout.operator('oak.export_game')

for key,label,default,lo,hi in controls:
    setattr(bpy.types.Scene,'oak_'+key,bpy.props.FloatProperty(name=label,default=default,min=lo,max=hi,precision=1))
bpy.types.Scene.oak_branch_seed=bpy.props.IntProperty(name='Branch seed',default=193,min=0,max=9999)
bpy.types.Scene.oak_seed=bpy.props.IntProperty(name='Root seed',default=72,min=0,max=9999)
bpy.types.Scene.oak_leaders=bpy.props.IntProperty(name='Trunk leaders',default=1,min=1,max=6)
bpy.types.Scene.oak_branches=bpy.props.IntProperty(name='Main branches',default=12,min=8,max=36)
bpy.types.Scene.oak_forks=bpy.props.IntProperty(name='Forks per branch',default=1,min=1,max=2)
for cls in (OAK_OT_rebuild,OAK_OT_export,OAK_PT_shape):
    old=getattr(bpy.types,cls.__name__,None)
    if old: bpy.utils.unregister_class(old)
    bpy.utils.register_class(cls)
