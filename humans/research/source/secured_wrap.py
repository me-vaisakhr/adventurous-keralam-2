"""Secured wrap constraints: hidden circumference + free visible front overlap.

The hidden closure approximates tuck/friction, not a sewn real-world garment.
Distributed weak anatomical guides stop cloth from remaining trapped after a bend.
"""
import bpy,math
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree

def make_secured_wrap(rig,collider,height,folded,offset):
 cols=97;inner=65;rows=41;waist=height*.574;hem=height*(.31 if folded else .060);drop=waist-hem
 ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
 bones=['pelvis','thigh_l','thigh_r','calf_l','calf_r'];skin={n:rig.pose.bones[n].matrix@rig.data.bones[n].matrix_local.inverted()for n in bones};points=[];targets=[];weights=[];pins=[]
 for row in range(rows):
  t=row/(rows-1)
  for col in range(cols):
   outer=col>=inner;u=(col-inner)/(cols-inner-1)if outer else col/inner
   depth=(2*t if t<=.5 else 2*(1-t))if folded and outer else t
   returned=max(0,2*t-1)if folded and outer else 0
   angle=(-1.45+1.48*u)if outer else math.tau*u
   angle=angle*(1-.86*returned**2)+.03*returned**2
   margin=(.012 if outer else 0)+.008*returned
   crease=.003*math.sin(angle*11+.4)*math.sin(math.pi*depth)
   z=waist-drop*depth
   if folded:z+=.055*max(0,math.cos(angle))**6*math.sin(math.pi*depth/2)
   p=Vector((offset.x+(.25+margin+crease)*math.sin(angle),offset.y-.012-(.215+margin+crease)*math.cos(angle),z))
   target=p.copy();direction=Vector((math.sin(angle),-math.cos(angle),0));g=max(0,1-depth/.14);g=g*g*(3-2*g)
   if g:
    hit,_,_,_=tree.ray_cast(Vector((offset.x,offset.y-.012,z)),direction,.7)
    if hit is not None:target=target.lerp(hit+direction*(.007+margin),g)
   leg=.72*depth**1.2;calf=max(0,min(1,(.48-z)/.30))*.80 if not folded else 0
   side=max(0,min(1,.5+(p.x-offset.x)/.30))
   w={'pelvis':1-leg,'thigh_l':leg*(1-calf)*side,'thigh_r':leg*(1-calf)*(1-side),'calf_l':leg*calf*side,'calf_r':leg*calf*(1-side)}
   blend=Matrix([[sum(w[n]*skin[n][r][c]for n in bones)for c in range(4)]for r in range(4)]);inverse=blend.inverted_safe();points.append(inverse@p);targets.append(inverse@target);weights.append(w)
   pin=1 if row==0 else .75 if row==1 else .20 if row==2 else .035
   if folded and outer:pin=max(pin,.65 if t>.5 else .16)
   pins.append(pin)
 faces=[]
 for row in range(rows-1):
  for col in range(inner):
   a=row*cols+col;b=row*cols+(col+1)%inner;faces.append((a+cols,b+cols,b,a))
  for col in range(inner,cols-1):
   a=row*cols+col;faces.append((a+cols,a+cols+1,a+1,a))
 mesh=bpy.data.meshes.new('Secured circumferential support and front overlap');mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('Secured dynamic mundu',mesh);bpy.context.collection.objects.link(obj)
 for n in bones:
  group=obj.vertex_groups.new(name=n)
  for i,w in enumerate(weights):
   if w[n]>0:group.add([i],w[n],'REPLACE')
 arm=obj.modifiers.new('Anatomical loose garment guides','ARMATURE');arm.object=rig
 obj.shape_key_add(name='Dressed wrap');key=obj.shape_key_add(name='Waist tuck')
 for i,p in enumerate(targets):key.data[i].co=p
 key.value=0;key.keyframe_insert('value',frame=1);key.value=1;key.keyframe_insert('value',frame=75)
 pin=obj.vertex_groups.new(name='Tuck and distributed soft restraint')
 for i,w in enumerate(pins):pin.add([i],w,'REPLACE')
 cloth=obj.modifiers.new('Secured cotton dynamics','CLOTH');s=cloth.settings;s.quality=10;s.mass=.12;s.tension_stiffness=35;s.compression_stiffness=30;s.shear_stiffness=20;s.bending_stiffness=.035;s.vertex_group_mass=pin.name;s.pin_stiffness=40;s.air_damping=4;s.tension_damping=10;s.compression_damping=10;s.shear_damping=10
 c=cloth.collision_settings;c.use_collision=True;c.distance_min=.004;c.collision_quality=6;c.use_self_collision=True;c.self_distance_min=.0025;c.self_friction=4
 return obj,cloth,cols,rows,inner
