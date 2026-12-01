"""Bounded position-constraint settling of the same open rectangular pattern.
Static research candidate only. Explicit distance constraints avoid the unstable
force integration of the prior experiment. It is not a completed cloth solver.
"""
import bpy,sys,json,array,math,hashlib,numpy as np
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
captured='--capture'in sys.argv
if captured:from captured_seated_pattern import points,faces,cols,rows,body,collider,clip,base,folded,mode,row_spans
else:
 from seated_pattern import points,faces,cols,rows,body,collider,clip,base
 folded=False;mode='long';row_spans=[2*math.pi+(.5*math.pi*(1-row/(rows-1))+.12*row/(rows-1))for row in range(rows)]
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
p=np.array(points,dtype=np.float64);previous=p.copy();anchor=p.copy();inverse=np.ones(len(p));inverse[:cols]=0;groups=[]
if folded:inverse[-5:]=0
for axis in ['h','v','d1','d2']:
 for parity in range(2):
  pairs=[]
  for row in range(rows):
   for col in range(cols):
    if axis=='h'and col<cols-1 and col%2==parity:pairs.append((row*cols+col,row*cols+col+1))
    if axis=='v'and row<rows-1 and row%2==parity:pairs.append((row*cols+col,(row+1)*cols+col))
    if axis=='d1'and row<rows-1 and col<cols-1 and row%2==parity:pairs.append((row*cols+col,(row+1)*cols+col+1))
    if axis=='d2'and row<rows-1 and col>0 and row%2==parity:pairs.append((row*cols+col,(row+1)*cols+col-1))
  ij=np.array(pairs);length=2.10/(cols-1)if axis=='h'else .90/(rows-1)if axis=='v'else math.hypot(2.10/(cols-1),.90/(rows-1));length=np.linalg.norm(anchor[ij[:,1]]-anchor[ij[:,0]],axis=1)*1.02;groups.append((ij[:,0],ij[:,1],length,.65 if axis in ['h','v']else .18))
ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(poly.vertices)for poly in ev.data.polygons]);max_projection=0
def inside(point):
 direction=Vector((1,.173,.091)).normalized();origin=point+direction*.00001;hits=0
 for _ in range(24):
  hit,_,_,_=tree.ray_cast(origin,direction,3)
  if hit is None:break
  hits+=1;origin=hit+direction*.0001
 return hits%2==1
for step in range(240):
 velocity=(p-previous)*.85;previous=p.copy();p+=velocity;p[:,2]-=9.81/120**2
 for iteration in range(5):
  for i,j,length,stiffness in groups:
   d=p[j]-p[i];distance=np.linalg.norm(d,axis=1);weight=inverse[i]+inverse[j];factor=np.divide((distance-length)*stiffness,np.maximum(distance,1e-9)*np.maximum(weight,1),out=np.zeros_like(distance),where=weight>0);correction=d*factor[:,None];p[i]+=correction*inverse[i,None];p[j]-=correction*inverse[j,None]
  # Authored friction/tuck guides retain the intended worn drape while
  # distance constraints form small folds. This is deliberately guided game
  # cloth, not an unrestricted sheet falling off the wearer.
  p[cols:]+=(anchor[cols:]-p[cols:])*.008
  p[:cols]=anchor[:cols];p[:,2]=np.maximum(p[:,2],.010)
  # Static contacts use the exact rendered skin. The hands stay clear of
  # this authored lap surface; no body triangles are removed for coverage.
  if iteration in [1,4]:
   for k in range(cols,len(p)):
    hit,normal,face,distance=tree.find_nearest(Vector(p[k]))
    if hit is None:continue
    signed=(Vector(p[k])-hit).dot(normal)
    if distance<.006 or inside(Vector(p[k])):
     target=hit+normal*.006
     if inside(target):target=hit-normal*.006
     correction=target-Vector(p[k])
     if correction.length>.025:correction=correction.normalized()*.025
     max_projection=max(max_projection,correction.length);p[k]+=correction
 if step%4==0:
  kd=KDTree(len(p))
  for k,position in enumerate(p):kd.insert(position,k)
  kd.balance()
  for k in range(cols,len(p)):
   for point,j,distance in kd.find_range(p[k],.004):
    if j<=k or(abs(k//cols-j//cols)<3 and abs(k%cols-j%cols)<3)or distance<1e-8:continue
    delta=p[k]-p[j];distance=float(np.linalg.norm(delta))
    if distance>=.004 or distance<1e-8:continue
    direction=delta/distance;correction=direction*(.004-distance)*.4;p[k]+=correction
    if j>=cols:p[j]-=correction
 assert np.isfinite(p).all()and np.max(np.abs(p))<1.5,('Position projection unstable',step,float(np.max(np.abs(p))))
 if step%40==0:print('POSITION_SETTLE',step,float(np.max(np.abs(p))),flush=True)
# Keep the visible front edge above its underlap. Particle separation alone
# cannot stop two broad overlapping triangles from becoming coplanar.
def order_overlap():
 for row in range(rows):
  t=row/(rows-1);span=row_spans[row];offset=2*math.pi/span*(cols-1)
  for col in range(math.ceil(offset),cols):
   under=col-offset;j=int(under);fraction=under-j;k=row*cols+col;under_point=p[row*cols+j]*(1-fraction)+p[row*cols+min(cols-1,j+1)]*fraction
   dr=anchor[min(rows-1,row+1)*cols+col]-anchor[max(0,row-1)*cols+col];dc=anchor[row*cols+min(cols-1,col+1)]-anchor[row*cols+max(0,col-1)];normal=np.cross(dr,dc);normal/=max(1e-9,float(np.linalg.norm(normal)));gap=float(np.dot(p[k]-under_point,normal))
   if gap<.010:p[k]+=normal*min(.010,.010-gap)
 if folded:
  for row in range(rows//2+1,rows):
   under_row=rows-1-row
   for col in range(cols):
    k=row*cols+col;j=under_row*cols+col;dr=anchor[min(rows-1,under_row+1)*cols+col]-anchor[max(0,under_row-1)*cols+col];dc=anchor[under_row*cols+min(cols-1,col+1)]-anchor[under_row*cols+max(0,col-1)];normal=np.cross(dr,dc);normal/=max(1e-9,float(np.linalg.norm(normal)));gap=float(np.dot(p[k]-p[j],normal))
    if gap<.006 and np.linalg.norm(p[k]-p[j])<.04:p[k]+=normal*min(.006,.006-gap)
edges=sorted({tuple(sorted((face[i],face[(i+1)%3])))for face in faces for i in range(3)})
for repair in range(8):
 contacts=0
 for i,j in edges:
  delta=Vector(p[j]-p[i]);length=delta.length
  if length<.0001:continue
  direction=delta/length;entry,_,_,distance=tree.ray_cast(Vector(p[i])+direction*.00001,direction,length-.00002)
  if entry is None:continue
  exit,_,_,_=tree.ray_cast(entry+direction*.0001,direction,length-distance)
  sample=(entry+exit)*.5 if exit is not None else entry+direction*.0005
  if not inside(sample):continue
  near,n,_,_=tree.find_nearest(sample);target=near+n*.006
  if inside(target):target=near-n*.006
  correction=target-sample
  if correction.length>.008:correction=correction.normalized()*.008
  if i>=cols:p[i]+=correction
  if j>=cols:p[j]+=correction
  contacts+=1
 for k in range(cols,len(p)):
  near,n,_,distance=tree.find_nearest(Vector(p[k]))
  if distance<.004 or inside(Vector(p[k])):
   target=near+n*.006
   if inside(target):target=near-n*.006
   correction=target-Vector(p[k])
   if correction.length>.010:correction=correction.normalized()*.010
   p[k]+=correction
 order_overlap();p[:,2]=np.maximum(p[:,2],.010);print('STATIC_CONTACT_REPAIR',repair,contacts,flush=True)
# A flexed knee is a convex support. Nearest-normal contact can push a
# triangle into the crease underneath it; enforce unilateral vertical support
# on the lap region using the actual rendered lower-body surface.
if captured:
 arm_ids={g.index for g in body.vertex_groups if g.name.startswith(('upperarm','lowerarm','hand','index_','middle_','ring_','pinky_','thumb_'))}
 lower_faces=[list(f.vertices)for f in ev.data.polygons if all(body.data.vertices[j].co.z<.92 and sum(g.weight for g in ev.data.vertices[j].groups if g.group in arm_ids)<.25 for j in f.vertices)]
 support_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],lower_faces)
 support_start=p.copy()
 for iteration in range(10):
  changed=0
  for i,j in edges:
   row=(i//cols+j//cols)*.5;t=row/(rows-1);depth=(2*t if t<=.5 else 2*(1-t))if folded else t
   if depth>.84:continue
   for fraction in [.0,.25,.5,.75,1.]:
    q=p[i]*(1-fraction)+p[j]*fraction
    hit,_,_,_=support_tree.ray_cast(Vector((q[0],q[1],.65)),Vector((0,0,-1)),.65)
    if hit is None:continue
    deficit=hit.z+.006-q[2]
    if 0<deficit<.12:
     # Raise both ends equally: no localized spikes from barycentric division.
     p[i,2]=min(support_start[i,2]+.07,p[i,2]+deficit);p[j,2]=min(support_start[j,2]+.07,p[j,2]+deficit);changed+=1
  print('LAP_TRIANGLE_SUPPORT',iteration,changed,flush=True)
  if not changed:break
if captured and not folded:
 # The hanging hem stays outside the authored lower-body silhouette. A
 # nearest-normal repair must not pull that side wall into a flexed knee.
 center=np.array([0.,.06])
 for k in range(cols,len(p)):
  if (k//cols)/(rows-1)<.72:continue
  radial=p[k,:2]-center;radius=float(np.linalg.norm(radial));minimum=float(np.linalg.norm(anchor[k,:2]-center))-.004
  if radius<minimum and radius>1e-6:p[k,:2]=center+radial/radius*minimum
shape_offset=float(np.max(np.linalg.norm(p-anchor,axis=1)));print('STATIC_MAX_SHAPE_OFFSET',shape_offset,flush=True)
assert shape_offset<.10,'Reject inflated cloth candidate before writing cache'
for key in ['anatomical_support','support_revision','support_reference','free_motion_limit_m','raw_solver','cloth_ease_m','support_engine_sha256','support_prop_digest']:
 base.pop(key,None)
folder=R/('assets/seated-capture'if captured else 'assets/projected-pilots');folder.mkdir(exist_ok=True);flat=array.array('f',(v for point in p for v in(point[0],point[2],-point[1])));(folder/f'floor-{mode}.bin').write_bytes(flat.tobytes()*len(clip['frames']));(folder/f'floor-{mode}-unpressed.bin').write_bytes(flat.tobytes()*len(clip['frames']));base.update(unpressed_file=('seated-capture/'if captured else 'projected-pilots/')+f'floor-{mode}-unpressed.bin',cols=cols,rows=rows,inner_columns=0,construction='open-rectangular-wrap',file=('seated-capture/'if captured else 'projected-pilots/')+f'floor-{mode}.bin',solver='Authored static open-sheet drape with 2% local rest ease, weak retention guides and body contacts',static_pose_phase=.85,static_drape=True,total_mass_kg=.45,physical_hem_border=True,experimental=True,rest_metric='authored seated surface plus 2% local ease',max_contact_projection_m=max_projection,max_shape_offset_m=shape_offset,drape_source_sha256=hashlib.sha256(Path(__file__).read_bytes()+(R/'source'/('captured_seated_pattern.py'if captured else 'seated_pattern.py')).read_bytes()+(R/'source/seated_recording.py').read_bytes()if captured else Path(__file__).read_bytes()+(R/'source/seated_pattern.py').read_bytes()).hexdigest());(folder/f'Floor-{mode}.json').write_text(json.dumps(base,indent=2));print('PROJECTED_SEATED_WRAP_READY',flush=True)
