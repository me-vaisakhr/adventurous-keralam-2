"""Restore true skin clearance after periodic endpoint blending."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,scene,cam=prepare_actor();clip=next(c for c in clips if c['label']=='Jog');path=R/'assets/physical-contacts/Jog-long.json';c=json.loads(path.read_text());a=array.array('f');a.frombytes((R/'assets'/c['file']).read_bytes());cols=c['cols'];rows=c['rows'];count=cols*rows;stride=count*3;faces=[]
for row in range(rows-1):
 for col in range(cols-1):
  k=row*cols+col;faces.extend([(k,k+1,k+1+cols),(k,k+1+cols,k+cols)])
edges=sorted({tuple(sorted((f[i],f[(i+1)%3])))for f in faces for i in range(3)});maximum=0
for frame in list(range(11))+list(range(c['frames']-11,c['frames']-1)):
 apply_pose(rig,clip['frames'][frame]);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(f.vertices)for f in ev.data.polygons]);p=[Vector((a[frame*stride+i],-a[frame*stride+i+2],a[frame*stride+i+1]))for i in range(0,stride,3)];original=[q.copy()for q in p]
 def inside(point):
  direction=Vector((1,.173,.091)).normalized();origin=point+direction*.00001;hits=0
  for _ in range(24):
   hit,_,_,_=tree.ray_cast(origin,direction,3)
   if hit is None:break
   hits+=1;origin=hit+direction*.0001
  return hits%2==1
 def correction(point):
  near,n,_,distance=tree.find_nearest(point);target=near+n*.004
  if inside(target):target=near-n*.004
  delta=target-point
  if delta.length>.012:delta=delta.normalized()*.012
  return delta
 for iteration in range(16):
  contacts=0
  for i,q in enumerate(p):
   _,_,_,distance=tree.find_nearest(q)
   if distance<.003 or inside(q):p[i]+=correction(q);contacts+=1
  for i,j in edges:
   d=p[j]-p[i];length=d.length
   if length<.0001:continue
   direction=d/length;entry,_,_,distance=tree.ray_cast(p[i]+direction*.00002,direction,length-.00004)
   if entry is None:continue
   exit,_,_,_=tree.ray_cast(entry+direction*.0001,direction,max(.0001,length-distance))
   sample=(entry+exit)*.5 if exit is not None else entry+direction*.0005
   if not inside(sample):continue
   delta=correction(sample);p[i]+=delta;p[j]+=delta;contacts+=1
  if contacts==0:break
 for k,q in enumerate(p):
  maximum=max(maximum,(q-original[k]).length);a[frame*stride+k*3:frame*stride+k*3+3]=array.array('f',[q.x,q.z,-q.y])
 print('LOOP_CONTACT_REPAIR',frame,iteration,contacts,flush=True)
a[-stride:]=a[:stride];assert maximum<.09,('Reject excessive loop correction',maximum);(R/'assets'/c['file']).write_bytes(a.tobytes());c['loop_contact_correction_max_m']=maximum;path.write_text(json.dumps(c,indent=2));print('CLOSED_LOOP_CONTACTS_READY',maximum,flush=True)
