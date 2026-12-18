"""Optional studio inspection, Blender 4.3."""
import bpy,math, os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.abspath('fuel.glb'))
sc.render.engine='CYCLES';sc.cycles.samples=5;sc.cycles.use_denoising=False
sc.render.resolution_x=1200;sc.render.resolution_y=660;sc.render.resolution_percentage=100
sc.world=bpy.data.worlds.new('Studio');sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.35,.42,.55,1)
def B(v):
    x,y,z=v
    return Vector((x,-z,y))
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,.0))
floor=bpy.context.object
mat=bpy.data.materials.new('Concrete');mat.use_nodes=True
mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.08,.08,.08,1)
floor.data.materials.append(mat)
def point(ob,pos,aim):
    ob.location=B(pos)
    ob.rotation_euler=(B(aim)-B(pos)).to_track_quat('-Z','Y').to_euler()
for pos,energy,size,color in [((14,17,-8),7100,14,(1.,.87,.69)),((-15,16,2),5500,9,(.82,.9,1.)),((7,13,16),8400,9,(1.,.9,.8))]:
    bpy.ops.object.light_add(type='AREA')
    lamp=bpy.context.object
    lamp.data.energy=energy;lamp.data.size=size;lamp.data.color=color
    point(lamp,pos,(0,.6,0))
bpy.ops.object.camera_add()
cam=bpy.context.object
sc.camera=cam
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.data.energy=2.1
sun.data.angle=.11
point(sun,(-12,10,7),(0,0,0))
for name,pos,aim,lens in [('station',(-17,7.4,26),(-.78,1.96,.5),34),('dispenser',(5.6,1.8,5.183),(4.1,1.18,1.1),41),('overview',(15,9.5,23),(-.9,1.5,1.28),32),('shop',(-.81,1.612,1.09),(-3.48,1.69,-4.88),25)]:
    point(cam,pos,aim)
    cam.data.lens=lens;cam.data.clip_start=.035
    sc.render.filepath=os.path.abspath(name+'.png')
    bpy.ops.render.render(write_still=True)
