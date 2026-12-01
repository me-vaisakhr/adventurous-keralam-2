"""Small local clearance repair for the changed reference stance.
Reject large corrections or inflated area instead of expanding a body cage.
"""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,h,s,cam=prepare_actor();pose=json.loads((R/'assets/gesture-standing-motion.json').read_text())['frames'][0];apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
def inside(point):
 d=Vector((1,.173,.091)).normalized();o=point+d*.00001;hits=0
 for _ in range(30):
  hit,_,_,_=tree.ray_cast(o,d,3)
  if hit is None:break
  hits+=1;o=hit+d*.0001
 return hits%2==1
def project(point,clearance):
 near,n,_,distance=tree.find_nearest(point);q=near+n*clearance
 if inside(q):q=near-n*clearance
 return q-point
for path in sorted((R/'assets/gesture-standing').glob('*.json')):
 c=json.loads(path.read_text());cols=c['cols'];rows=c['rows'];inner=c.get('inner_columns',0);stride=cols*rows*3;edges=set();faces=[]
 for row in range(rows-1):
  for col in range(cols):
   if inner and col==inner-1:j=row*cols
   elif col==cols-1:continue
   else:j=row*cols+col+1
   k=row*cols+col;faces.extend([(k,j,j+cols),(k,j+cols,k+cols)])
 for f in faces:
  for i in range(3):edges.add(tuple(sorted((f[i],f[(i+1)%3]))))
 for file in {c['file'],*c.get('fold_variants',{}).values()}:
  raw=array.array('f');raw.frombytes((R/'assets'/file).read_bytes());points=[Vector((raw[i],-raw[i+2],raw[i+1]))for i in range(0,stride,3)];original=[q.copy()for q in points]
  for iteration in range(18):
   count=0
   for i,q in enumerate(points):
    clearance=.002 if i//cols<2 else .004;_,_,_,distance=tree.find_nearest(q)
    if distance<clearance or inside(q):
     delta=project(q,clearance);points[i]+=delta.normalized()*min(.004,delta.length);count+=1
   for i,j in edges:
    d=points[j]-points[i];length=d.length
    if length<.0001:continue
    direction=d/length;entry,_,_,distance=tree.ray_cast(points[i]+direction*.00002,direction,length-.00004)
    if entry is None:continue
    exit,_,_,_=tree.ray_cast(entry+direction*.0001,direction,max(.0001,length-distance));sample=(entry+exit)*.5 if exit is not None else entry+direction*.0005
    if not inside(sample):continue
    delta=project(sample,.004);delta=delta.normalized()*min(.004,delta.length);points[i]+=delta;points[j]+=delta;count+=1
   if count==0:break
  maximum=max((q-p).length for p,q in zip(original,points));area=lambda p:sum((p[b]-p[a]).cross(p[d]-p[a]).length*.5 for a,b,d in faces);ratio=area(points)/area(original);print('STANCE_LOCAL_FIT',file,'max_correction_m',maximum,'area_ratio',ratio,'remaining',count,flush=True);assert maximum<.04 and ratio<1.10,'Reject correction that balloons the wrap'
  out=array.array('f',[v for q in points for v in(q.x,q.z,-q.y)]);out=out*c['frames'];(R/'assets'/file).write_bytes(out.tobytes())
 c['local_fit_guard']={'max_correction_m':maximum,'area_ratio':ratio};path.write_text(json.dumps(c,indent=2))
print('REFERENCE_STANCE_LOCAL_FIT_READY',flush=True)
