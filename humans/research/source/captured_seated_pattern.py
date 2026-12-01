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
from seated_recording import recorded_seated_pose
from mathutils.bvhtree import BVHTree
folded="--folded"in sys.argv;mode="folded"if folded else "long"
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Floor');phase=.85;f=round(phase*(len(clip['frames'])-1));pose,provenance=recorded_seated_pose(rig,body,clips);apply_pose(rig,pose);bpy.context.view_layer.update();rig.animation_data_clear();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h);collider.collision.thickness_outer=.002;collider.collision.thickness_inner=.002;collider.collision.use_normal=True;collider.collision.cloth_friction=10
base=json.loads((R/'assets/wardrobe'/f'Floor-{mode}.json').read_text());a=array.array('f');a.frombytes((R/'assets'/base['file']).read_bytes());cols=97;rows=49;stride=cols*rows*3;v=body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices;skin=np.array([tuple(p.co)for p in v]);waist=rig.pose.bones['pelvis'].head.copy()+Vector((0,0,.115));neutral_z=.957;waist_ids=[p.index for p in body.data.vertices if abs(p.co.z-1.002)<.025];arm_groups={g.index for g in body.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','index_','middle_','ring_','pinky_','thumb_'))};waist_ids=[i for i in waist_ids if abs(body.data.vertices[i].co.x)<.25 and sum(g.weight for g in body.data.vertices[i].groups if g.group in arm_groups)<.25];lower_ids=[p.index for p in body.data.vertices if p.co.z<neutral_z+.025 and sum(g.weight for g in p.groups if g.group in arm_groups)<.25];lower=skin[lower_ids];xy=[Vector(p[:2])for p in lower];hull=[xy[i]for i in convex_hull_2d(xy)];normals=np.array([(math.cos(k*2*math.pi/48)*s,math.sin(k*2*math.pi/48)*s,1.)for s in [.3,.8,1.8,4.]for k in range(48)]+[(0,0,1.)]);planes=np.max(lower@normals.T,axis=0)
def cross(a,b):return a.x*b.y-a.y*b.x
base.update(static_pose_digest=hashlib.sha256(json.dumps(pose,sort_keys=True,separators=(',',':')).encode()).hexdigest(),capture=provenance,actor_asset=f'seated-capture-{mode}.glb',animation_key='SeatedFolded'if folded else 'SeatedFull')
pose_path=R/'assets/seated-review-base.json';pose_text=json.dumps({'pose':pose,'provenance':provenance},indent=2)
if not pose_path.exists()or pose_path.read_text()!=pose_text:pose_path.write_text(pose_text)
shirt_ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());shirt_tree=BVHTree.FromPolygons([v.co.copy()for v in shirt_ev.data.vertices],[list(p.vertices)for p in shirt_ev.data.polygons]);row_spans=[];points=[]
for row in range(rows):
 t=row/(rows-1);depth=(2*t if t<=.5 else 2*(1-t))if folded else t;spread=min(1,depth/.72);span=2*math.pi+(.5*math.pi*(1-depth)+.12*depth);row_spans.append(span)
 for col in range(cols):
  u=col/(cols-1);angle=-math.pi/2-span*(1-u);direction=Vector((math.cos(angle),math.sin(angle)));center=Vector(waist[:2]);radius=.15
  for j,p in enumerate(hull):
   edge=hull[(j+1)%len(hull)]-p;den=cross(direction,edge)
   if abs(den)<1e-8:continue
   r=cross(p-center,edge)/den;edge_u=cross(p-center,direction)/den
   if r>0 and 0<=edge_u<=1:radius=max(radius,r)
  radial=max((skin[i,0]-waist.x)*direction.x+(skin[i,1]-waist.y)*direction.y for i in waist_ids)+.010
  # The returned front edge is outside its underlap by 7 mm at matching angles.
  layer=.007*u;radius+=(.015 if folded else .025)+layer;start=center+direction*(radial+layer);pos=start.lerp(center+direction*radius,spread);roof=float(np.min(planes-normals[:,0]*pos.x-normals[:,1]*pos.y))+.018;z=max(.016,waist.z*(1-spread)**1.7,roof);fall=max(0,(depth-.72)/.28);hem_z=.016;z=z*(1-fall)+hem_z*fall
  if folded and t>.5:
   return_weight=(t-.5)*2;front=max(0,-math.sin(angle))**6;pos+=direction*(.006*math.sin(math.pi*return_weight/2));z+=.006*math.sin(math.pi*return_weight/2)+.05*front*return_weight**3
   if return_weight>.75 and front>.2:
    hit,_,_,_=shirt_tree.ray_cast(Vector((pos.x,-1,z)),Vector((0,1,0)),2)
    if hit is not None:pos.y=min(pos.y,hit.y-.008*return_weight)
  if row==0:
   z=waist.z
   support,_,_,_=shirt_tree.ray_cast(Vector((pos.x,pos.y,waist.z+.12)),Vector((0,0,-1)),.16)
   # The actual leg support is resolved below; the tucked edge must stay
   # beneath the shirt without cutting through a flexed upper thigh.
   skin_tree=BVHTree.FromPolygons([v.co.copy()for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices],[list(f.vertices)for f in body.data.polygons])if col==0 else skin_tree
   support,_,_,_=skin_tree.ray_cast(Vector((pos.x,pos.y,waist.z+.12)),Vector((0,0,-1)),.16)
   if support is not None:z=max(z,support.z+.008)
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
