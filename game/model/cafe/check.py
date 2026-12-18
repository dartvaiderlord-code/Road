"""Offline geometry validation and preview. Run with blender -b --python check.py."""
import os,bpy,math
from pathlib import Path
from mathutils import Vector
where=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(where/'cafe.glb'))
mesh=next(o for o in sc.objects if o.type=='MESH')
p=mesh.data
assert not p.validate()
print('Checked',len(p.vertices),'vertices,',len(p.polygons),'triangles,',len(p.materials),'materials')
assert len(p.materials)<=10 and len(p.polygons)<30000
assert mesh.dimensions.x<=17 and mesh.dimensions.y<=13
assert min(v.co.z for v in p.vertices)<=-1.49
sc.render.engine='CYCLES';sc.cycles.samples=4;sc.cycles.use_denoising=False
sc.render.resolution_x=1024;sc.render.resolution_y=664;sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('Studio');sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.51,.59,.72,1)
def B(v):
    x,y,z=v
    return Vector((x,-z,y))
def point(ob,pos,aim):
    ob.location=B(pos)
    ob.rotation_euler=(B(aim)-B(pos)).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='SUN')
lamp=bpy.context.object
lamp.data.energy=2.3;lamp.data.angle=.13;lamp.data.color=(1.,.945,.794)
point(lamp,(36,38,25),(0,0,0))
bpy.ops.mesh.primitive_plane_add(size=2000,location=(0,0,-.001))
mat=bpy.data.materials.new('Ground')
mat.diffuse_color=(.145,.162,.151,1)
bpy.context.object.data.materials.append(mat)
bpy.ops.object.camera_add()
cam=bpy.context.object;sc.camera=cam
for name,pos,aim,lens in [('front',(5,2.1,22.64),(0,3.55,0),37),('angle',(-15,4,19),(0,3.2,0),36),('close',(5,1.71,10),(.1,2.53,2),33)]:
    point(cam,pos,aim)
    cam.data.lens=lens;cam.data.clip_start=.1;cam.data.clip_end=1600
    sc.render.filepath=str(where/(name+'.png'))
    bpy.ops.render.render(write_still=True)
