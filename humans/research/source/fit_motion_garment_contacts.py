"""Fit cached cloth to actual posed skin using two-sided mesh contacts.
Separate candidate caches; original wardrobe remains unchanged.
"""
import bpy,sys,json,array,math,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();label=sys.argv[sys.argv.index('--clip')+1]if '--clip'in sys.argv else 'Jog';clip=next(c for c in clips if c['label']==label);mode=sys.argv[sys.argv.index('--mode')+1]if '--mode'in sys.argv else 'long';c=json.loads((R/'assets/wardrobe'/f'{label}-{mode}.json').read_text());raw=array.array('f');raw.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);count=cols*rows;stride=count*3;faces=[]
for row in range(rows-1):
 for col in range(cols):
  if inner and col==inner-1:b=row*cols
  elif col==cols-1:continue
  else:b=row*cols+col+1
  a=row*cols+col;faces.extend([(a,b+cols,b),(a,a+cols,b+cols)])
edges=sorted({tuple(sorted((f[i],f[(i+1)%3])))for f in faces for i in range(3)})
leg_groups={g.index for g in body.vertex_groups if g.name.startswith(('pelvis','thigh_','calf_','foot_','ball_'))};arm_groups={g.index for g in body.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','index_','middle_','ring_','pinky_','thumb_'))};protected=[v.index for v in body.data.vertices if (.59 if mode=='folded'else .17)<v.co.z<1.04 and sum(g.weight for g in v.groups if g.group in leg_groups)>.5];skin_faces=[list(f.vertices)for f in body.data.polygons if all(sum(g.weight for g in body.data.vertices[i].groups if g.group in arm_groups)<.25 for i in f.vertices)];output=array.array('f');max_move=0
for frame,pose in enumerate(clip['frames']):
 apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());skin=[v.co.copy()for v in ev.data.vertices];skin_tree=BVHTree.FromPolygons(skin,skin_faces);p=[Vector((raw[frame*stride+i],-raw[frame*stride+i+2],raw[frame*stride+i+1]))for i in range(0,stride,3)];anchor=[q.copy()for q in p]
 # Material at the waist follows actual skin with a thin cotton clearance,
 # rather than occupying the same outer radius as the untucked shirt hem.
 for row in range(3):
  weight=[1.,.7,.3][row]
  for col in range(cols):
   k=row*cols+col;q=p[k];root=rig.pose.bones['pelvis'].head;direction=Vector((q.x-root.x,q.y-root.y,0))
   if direction.length<.01:continue
   direction.normalize();hit,n,_,_=skin_tree.ray_cast(Vector((root.x,root.y,q.z)),direction,.65)
   if hit is not None:p[k]=q.lerp(hit+direction*(.004+(.003 if inner and col>=inner else 0)),weight)
 for iteration in range(14):
  tree=BVHTree.FromPolygons(p,faces);deltas=[Vector()for _ in p];weights=np.zeros(count);contacts=0
  # Skin vertices on the wrong side of a cloth triangle push that triangle
  # towards the surface. This catches a leg piercing a broad cloth face.
  for i in protected:
   q=skin[i];near,n,face,distance=tree.find_nearest(q)
   if near is None or distance>.18:continue
   signed=(q-near).dot(n)
   if signed<-.001 or signed>.12:continue
   row=min(faces[face])//cols
   if row>=rows-2:continue
   if signed>=-.001:
    delta=n*(signed+.004);length=delta.length
    if length>.025:delta*=.025/length
    for k in faces[face]:deltas[k]+=delta;weights[k]+=1
    contacts+=1
  for k in range(count):
   if weights[k]:p[k]+=deltas[k]/weights[k]
  # Resolve exact cloth-edge / skin intersections as well as vertex proximity.
  for i,j in edges:
   delta=p[j]-p[i];length=delta.length
   if length<.0001:continue
   hit,n,_,distance=skin_tree.ray_cast(p[i]+delta.normalized()*.00005,delta.normalized(),length-.0001)
   if hit is None:continue
   exit,_,_,_=skin_tree.ray_cast(hit+delta.normalized()*.0001,delta.normalized(),max(.0001,length-distance))
   sample=(hit+exit)*.5 if exit is not None else hit
   near,normal,_,_=skin_tree.find_nearest(sample);correction=near+normal*.005-sample
   if correction.length>.02:correction=correction.normalized()*.02
   p[i]+=correction;p[j]+=correction;contacts+=1
  for k,q in enumerate(p):
   near,n,_,distance=skin_tree.find_nearest(q)
   if distance<.003:q+=n*(.004-distance)
   q.z=max(.008,q.z)
  if iteration in [3,7,13]and frame%24==0:print('GARMENT_CONTACT',label,mode,frame,iteration,contacts,flush=True)
 max_move=max(max_move,max((q-a).length for q,a in zip(p,anchor)));output.extend(v for q in p for v in(q.x,q.z,-q.y))
folder=R/'assets/contact-fitted';folder.mkdir(exist_ok=True);file=label.lower()+'-'+mode+'.bin';(folder/file).write_bytes(output.tobytes());c.update(file='contact-fitted/'+file,contact_fit='Actual skin vertex/triangle and cloth edge contacts',max_contact_fit_m=max_move,experimental=True);c.pop('fold_variants',None);(folder/f'{label}-{mode}.json').write_text(json.dumps(c,indent=2));print('MOTION_GARMENT_CONTACT_READY',label,mode,max_move,flush=True)
