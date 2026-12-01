"""Static cloth-pattern study: one open cotton rectangle, not a sewn tube.
A gathered waist anchors a 2.10 x 0.90 m sheet; its front edges can overlap
and slide. Pose is locked while the cloth settles against the crossed legs.
"""
import bpy,sys,json,array,math,hashlib,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import convex_hull_2d
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');phase=.85;f=round(phase*(len(clip['frames'])-1));apply_pose(rig,clip['frames'][f]);bpy.context.view_layer.update();rig.animation_data_clear();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h);collider.collision.thickness_outer=.002;collider.collision.thickness_inner=.002;collider.collision.use_normal=True;collider.collision.cloth_friction=10
base=json.loads((R/'assets/wardrobe/Floor-long.json').read_text());a=array.array('f');a.frombytes((R/'assets'/base['file']).read_bytes());cols=97;rows=49;stride=cols*rows*3;v=collider.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices;skin=np.array([tuple(p.co)for p in v]);waist=Vector((0,.06,.215));neutral_z=.957;waist_ids=[p.index for p in collider.data.vertices if abs(p.co.z-1.002)<.025];lower_ids=[p.index for p in collider.data.vertices if p.co.z<neutral_z+.025];lower=skin[lower_ids];xy=[Vector(p[:2])for p in lower];hull=[xy[i]for i in convex_hull_2d(xy)];normals=np.array([(math.cos(k*2*math.pi/48)*s,math.sin(k*2*math.pi/48)*s,1.)for s in [.3,.8,1.8,4.]for k in range(48)]+[(0,0,1.)]);planes=np.max(lower@normals.T,axis=0)
def cross(a,b):return a.x*b.y-a.y*b.x
points=[]
for row in range(rows):
 t=row/(rows-1);spread=min(1,t/.72);span=2*math.pi+(.5*math.pi*(1-t)+.12*t)
 for col in range(cols):
  u=col/(cols-1);angle=-math.pi/2-span*(1-u);direction=Vector((math.cos(angle),math.sin(angle)));center=Vector(waist[:2]);radius=.15
  for j,p in enumerate(hull):
   edge=hull[(j+1)%len(hull)]-p;den=cross(direction,edge)
   if abs(den)<1e-8:continue
   r=cross(p-center,edge)/den;edge_u=cross(p-center,direction)/den
   if r>0 and 0<=edge_u<=1:radius=max(radius,r)
  radial=max((skin[i,0]-waist.x)*direction.x+(skin[i,1]-waist.y)*direction.y for i in waist_ids)+.010
  # The returned front edge is outside its underlap by 7 mm at matching angles.
  layer=.007*u;radius+=.035+layer;start=center+direction*(radial+layer);pos=start.lerp(center+direction*radius,spread);roof=float(np.min(planes-normals[:,0]*pos.x-normals[:,1]*pos.y))+.018;z=max(.016,waist.z*(1-spread)**1.7,roof);fall=max(0,(t-.72)/.28);z=z*(1-fall)+.016*fall
  if row==0:z=waist.z
  # Initial small gathers break perfect symmetry without pushing beyond a body-sized drape.
  pos+=direction*.0025*math.sin(u*math.pi*24)*math.sin(math.pi*t);points.append((pos.x,pos.y,z))
faces=[]
for row in range(rows-1):
 for col in range(cols-1):
  i=row*cols+col;j=i+1;faces.extend([(i,j+cols,j),(i,i+cols,j+cols)])
mesh=bpy.data.meshes.new('Single rectangular mundu');mesh.from_pydata(points,[],faces);mesh.update();obj=bpy.data.objects.new('Tailored seated mundu',mesh);bpy.context.collection.objects.link(obj);obj.shape_key_add(name='Dressed starting position');rest=obj.shape_key_add(name='Actual uncut cotton rectangle')
for row in range(rows):
 for col in range(cols):rest.data[row*cols+col].co=(2.10*col/(cols-1),0,-.90*row/(rows-1))
pin=obj.vertex_groups.new(name='Waist tuck')
for row in range(rows):
 for col in range(cols):
  weight=1 if row==0 else .15 if row==1 else .003
  pin.add([row*cols+col],weight,'REPLACE')
