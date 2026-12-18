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
for name,pos,aim,lens in [('rear',(-3.9,1.95,6),(0,.66,.2),53),('inside',(-.36,1.18,.2),(-.36,1,-1.1),18),('front',(4.1,1.35,-5.7),(0,.67,-.1),52),('chase',(0,2.4,6.1),(0,.8,0),42)]:
    point(cam,pos,aim)
    cam.data.lens=lens;cam.data.clip_start=.035
    sc.render.filepath=os.path.abspath(name+'.png')
    bpy.ops.render.render(write_still=True)
