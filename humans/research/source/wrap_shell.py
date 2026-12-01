"""Stable inner wrap and free overlap panel for game cloth.
The numerical inner closure approximates the tuck/friction of a real unsewn wrap.
"""
import bpy,math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scene_setup import material

def make_pattern(rig,body,height,folded=False,columns=97,rows=49):
 if not folded:
  from continuous_wrap import make_full_wrap
  return make_full_wrap(rig,body,height,columns,rows)
 inner=65;panel=columns-inner;waist=height*.574;hem=height*(.275 if folded else .045);drop=waist-hem
 rx=.225 if folded else .255;ry=.195 if folded else .215;points=[];targets=[];tex=[]
 anatomy=BVHTree.FromPolygons([v.co.copy()for v in body.data.vertices],[list(p.vertices)for p in body.data.polygons])
 for row in range(rows):
  t=row/(rows-1)
  for col in range(columns):
   outer=col>=inner;u=(col-inner)/(panel-1)if outer else col/inner
   # The internal support is single-layer. Only the free overlap returns
   # upward into the front tuck; doubling a closed tube made a boxy skirt.
   depth=(2*t if t<=.5 else 2*(1-t))if folded and outer else t
   angle=(-1.65+1.83*u)if outer else math.tau*u
   returned=max(0,2*t-1)if folded and outer else 0
   # Gather the returned free panel toward the front without pulling a
   # closed back ring through the torso. Preserve a broad lower fold.
   gathered=returned*returned*(3-2*returned)
   angle=angle*(1-.82*gathered)+.06*gathered
   margin=(.009 if outer else 0)+.007*returned
   pleat=(.004*math.sin(u*math.tau*5)*math.sin(math.pi*depth))if outer else .0015*math.sin(angle*9)*depth
   z=waist-drop*depth
   if folded:
    # Front rises at the tuck; the side and back retain knee-length drape.
    front=max(0,math.cos(angle))**6
    z+=.075*front*math.sin(math.pi*depth/2)
   points.append(((rx+margin+pleat)*math.sin(angle),-.012-(ry+margin+pleat)*math.cos(angle),z))
   gather=max(0,1-depth/.13);gather=gather*gather*(3-2*gather)
   direction=Vector((math.sin(angle),-math.cos(angle),0));origin=Vector((0,-.012,z))
   hit,_,_,_=anatomy.ray_cast(origin,direction,1)
   target=Vector(points[-1])
   if gather>0 and hit is not None:
    clearance=.006+(.004 if outer else 0)+(.004 if folded and t>.5 else 0)
    target=target.lerp(hit+direction*clearance,gather)
   targets.append(target)
   tex.append((u,t))
 faces=[]
 for j in range(rows-1):
  for i in range(inner):
   a=j*columns+i;b=j*columns+(i+1)%inner;faces.append((a+columns,b+columns,b,a))
  for i in range(inner,columns-1):
   a=j*columns+i;faces.append((a+columns,a+1+columns,a+1,a))
 mesh=bpy.data.meshes.new('Inner wrap with free front overlap');mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('FoldedMundu'if folded else 'FullMundu',mesh);bpy.context.collection.objects.link(obj)
 uv=mesh.uv_layers.new(name='Cotton pattern')
 for poly in mesh.polygons:
  poly.use_smooth=True
  for loop in poly.loop_indices:uv.data[loop].uv=tex[mesh.loops[loop].vertex_index]
 mesh.materials.append(material('Cotton ivory',(.86,.84,.76)));mesh.materials.append(material('Woven gold kara',(.58,.43,.17)))
 for poly in mesh.polygons:
  i=poly.vertices[0]%columns;t=tex[poly.vertices[0]][1];poly.material_index=1 if i>=columns-3 or(t>.955 and not folded)else 0
 obj.parent=rig;group=obj.vertex_groups.new(name='pelvis');group.add(list(range(len(points))),1,'REPLACE')
 if folded:
  # The restrained front panel follows the upper legs as well as the hip.
  # Pelvis-only pin targets cut through a raised thigh during jogging.
  left=obj.vertex_groups.new(name='thigh_l');right=obj.vertex_groups.new(name='thigh_r')
  left_sign=1 if rig.data.bones['thigh_l'].head_local.x>0 else -1
  for index,point in enumerate(points):
   if index%columns<inner:continue
   depth=max(0,min(1,(waist-point[2])/drop))
   leg_weight=.65*depth**1.2
   side=max(0,min(1,.5+left_sign*point[0]/(.35)))
   group.add([index],1-leg_weight,'REPLACE')
   left.add([index],leg_weight*side,'REPLACE');right.add([index],leg_weight*(1-side),'REPLACE')
 obj.shape_key_add(name='Developable starting wrap');key=obj.shape_key_add(name='Gathered tucked waist')
 for i,v in enumerate(key.data):v.co=targets[i]
 key.value=0;key.keyframe_insert('value',frame=1);key.value=1;key.keyframe_insert('value',frame=75)
 arm=obj.modifiers.new('Waist attachment','ARMATURE');arm.object=rig
 pin=obj.vertex_groups.new(name='Waist pins');pin.add(list(range(columns)),1,'REPLACE');pin.add(list(range(columns,2*columns)),.65,'REPLACE')
 if folded:
  # A waist tuck/friction constraint keeps the returned panel attached.
  # A freely simulated front return unfolded into a flag during running.
  # These are explicit authored constraints, not a calibrated friction model.
  for row in range(2,rows-1):
   t=row/(rows-1)
   pin.add(list(range(row*columns+inner,(row+1)*columns)),.85 if t>.5 else .70,'REPLACE')
  pin.add(list(range((rows-1)*columns+inner,rows*columns)),1,'REPLACE')
 cloth=obj.modifiers.new('Cotton dynamics','CLOTH');s=cloth.settings;s.quality=10;s.mass=.12;s.tension_stiffness=35;s.compression_stiffness=30;s.shear_stiffness=20;s.bending_stiffness=.04 if folded else .005;s.vertex_group_mass=pin.name;s.pin_stiffness=50;s.air_damping=2
 c=cloth.collision_settings;c.use_collision=True;c.distance_min=.003;c.collision_quality=6;c.use_self_collision=True;c.self_distance_min=.0015;c.self_friction=2
 return obj,cloth,columns,rows
