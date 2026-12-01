import bpy
from mathutils import Vector

def material(name,color,roughness=.8):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=roughness
 return m

def setup_scene():
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24
 scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
 scene.world.color=(.4,.4,.4)
 scene.view_settings.view_transform='AgX'
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.004));floor=bpy.context.object;floor.name='Study floor';floor.data.materials.append(material('Warm plaster',(.37,.40,.36)))
 floor.modifiers.new('Ground cloth contact','COLLISION');floor.collision.thickness_outer=.001;floor.collision.thickness_inner=.001
 for loc,power,size in [((3,-4,5),650,4),((-3,-1,3),450,3),((1,3,4),800,3)]:
  bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.rotation_euler=(Vector((0,0,.9))-light.location).to_track_quat('-Z','Y').to_euler()
 bpy.ops.object.camera_add(location=(2,-4,1.5));cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,.84))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=1.95;scene.camera=cam
 return scene,cam
