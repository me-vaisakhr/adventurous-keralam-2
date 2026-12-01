"""Full mundu: one unsewn rectangular sheet with an overlapping front edge.

The upper edge is constrained to approximate waist tuck/friction. Lower cloth
is simulated against the anatomy. This is the dressed state, not a recording
of the hands putting it on. Dimensions are fitted to this fixed research actor.
"""
import bpy,math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scene_setup import material

def make_full_wrap(rig,body,height,columns=97,rows=49):
 waist=height*.574;hem=height*.060;drop=waist-hem
 rx=.235;ry=.195;start=-1.75;end=math.tau+.18
 anatomy=BVHTree.FromPolygons([v.co.copy()for v in body.data.vertices],[list(p.vertices)for p in body.data.polygons])
 points=[];targets=[];uvs=[]
 for row in range(rows):
  t=row/(rows-1);z=waist-drop*t
  gather=max(0,1-t/.15);gather=gather*gather*(3-2*gather)
  for col in range(columns):
   u=col/(columns-1);angle=start+(end-start)*u
   # A slight continuous spiral separates the two layers of the same sheet.
   layer=.008*u;crease=.0015*math.sin(u*math.tau*7)*math.sin(math.pi*t)
   point=Vector(((rx+layer+crease)*math.sin(angle),-.012-(ry+layer+crease)*math.cos(angle),z))
   direction=Vector((math.sin(angle),-math.cos(angle),0))
   hit,_,_,_=anatomy.ray_cast(Vector((0,-.012,z)),direction,1)
   target=point.copy()
   if hit is not None and gather>0:target=target.lerp(hit+direction*(.006+layer),gather)
   points.append(point);targets.append(target);uvs.append((u,t))
 faces=[]
 for row in range(rows-1):
  for col in range(columns-1):
   a=row*columns+col;faces.append((a+columns,a+columns+1,a+1,a))
 mesh=bpy.data.meshes.new('Single rectangular mundu sheet');mesh.from_pydata(points,[],faces);mesh.update()
 obj=bpy.data.objects.new('FullMundu',mesh);bpy.context.collection.objects.link(obj)
 uv=mesh.uv_layers.new(name='Continuous cloth coordinates')
 for polygon in mesh.polygons:
  polygon.use_smooth=True
  for loop in polygon.loop_indices:uv.data[loop].uv=uvs[mesh.loops[loop].vertex_index]
 mesh.materials.append(material('Ivory cotton',(.86,.845,.79)));mesh.materials.append(material('Narrow blue kara',(.055,.085,.17)))
 for polygon in mesh.polygons:
  u,t=uvs[polygon.vertices[0]];polygon.material_index=1 if u>.988 or t>.970 else 0
 obj.parent=rig;group=obj.vertex_groups.new(name='pelvis');group.add(list(range(len(points))),1,'REPLACE')
 obj.shape_key_add(name='Continuous starting wrap');key=obj.shape_key_add(name='Waist secured beneath shirt')
 for i,v in enumerate(key.data):v.co=targets[i]
 key.value=0;key.keyframe_insert('value',frame=1);key.value=1;key.keyframe_insert('value',frame=75)
 arm=obj.modifiers.new('Waist follows pelvis','ARMATURE');arm.object=rig
 pin=obj.vertex_groups.new(name='Waist friction approximation');pin.add(list(range(columns)),1,'REPLACE');pin.add(list(range(columns,2*columns)),.7,'REPLACE')
 cloth=obj.modifiers.new('Wrapped cotton dynamics','CLOTH');s=cloth.settings
 s.quality=12;s.mass=.12;s.tension_stiffness=35;s.compression_stiffness=30;s.shear_stiffness=20;s.bending_stiffness=.025;s.vertex_group_mass=pin.name;s.pin_stiffness=50;s.air_damping=2
 c=cloth.collision_settings;c.use_collision=True;c.distance_min=.003;c.collision_quality=6;c.use_self_collision=True;c.self_distance_min=.0015;c.self_friction=3
 return obj,cloth,columns,rows
