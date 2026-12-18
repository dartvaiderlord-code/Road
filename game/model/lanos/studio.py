"""Optional studio renders, blender -b --python studio.py"""
import bpy,math, os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.abspath('car.glb'))
sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=False
sc.render.resolution_x=1024;sc.render.resolution_y=630;sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('Studio');sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.35,.42,.55,1)
def B(v):
    x,y,z=v
    return Vector((x,-z,y))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.002))
floor=bpy.context.object
mat=bpy.data.materials.new('Concrete');mat.use_nodes=True
mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.08,.08,.08,1)
floor.data.materials.append(mat)
def point(ob,pos,aim):
    ob.location=B(pos)
    ob.rotation_euler=(B(aim)-B(pos)).to_track_quat('-Z','Y').to_euler()
for pos,energy,size,color in [((3,4,-3),570,4,(1.,.87,.69)),((-4,4,0),430,3,(.82,.9,1.)),((0,3,6),520,3,(1.,.9,.8))]:
    bpy.ops.object.light_add(type='AREA')
    lamp=bpy.context.object
    lamp.data.energy=energy;lamp.data.size=size;lamp.data.color=color
    point(lamp,pos,(0,.6,0))
bpy.ops.object.camera_add()
cam=bpy.context.object
sc.camera=cam
for name,pos,aim,lens in [('profile',(-8.1,1.19,0),(0,.681,0),62),('quarter',(-4.3,1.47,-5.27),(0,.719,-.12),50),('back34',(4.42,1.555,5.035),(0,.69,0),51),('tail',(0,.893,8.75),(0,.81,.94),108),('rear',(-3.9,1.95,6),(0,.66,.2),53),('lamp',(-1.24,.975,2.964),(-.534,.754,1.97),51),('chase',(0,2.4,6.1),(0,.8,0),42),('pipe',(-.817,.254,2.847),(-.39,.248,1.934),44),('bottom',(-2.,-.8,4.0),(0,.19,.3),35),('inside',(-.36,1.18,.2),(-.36,1,-1.1),18),('front',(4.1,1.35,-5.7),(0,.67,-.1),52)]:
    sc.render.resolution_y=853 if name=='tail' else 630
    floor.hide_render=name=='bottom'
    point(cam,pos,aim)
    cam.data.lens=lens;cam.data.clip_start=.035
    sc.render.filepath=os.path.abspath(name+'.png')
    bpy.ops.render.render(write_still=True)
