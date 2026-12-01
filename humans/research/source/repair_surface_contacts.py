"""Offline radial clearance for cloth edges; preserves the front border angle."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
from shirt_front_tuck import tuck_shirt_front
rig,body,shirt,clips,height,scene,cam=prepare_actor();tuck_shirt_front(shirt);collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
backup=ROOT/'source/pre-surface-repair';backup.mkdir(exist_ok=True)
metadata=json.loads((ROOT/'assets/cloth-clips.json').read_text())
for info in metadata:
 if info['label']not in ['Walk','Jog','Standing']:continue
 cols=info['cols'];rows=info['rows'];stride=cols*rows*3;clip=next(c for c in clips if c['label']==info['label']);inner=info.get('inner_columns',0)
 files=info.get('fold_variants',{'default':info['file']});outputs={}
 for style,file in files.items():
  original=backup/file
  if not original.exists():original.write_bytes((ROOT/'assets'/file).read_bytes())
  data=array.array('f');data.frombytes(original.read_bytes());worst=0
  edges=set()
  for r in range(rows-1):
   for c in range(cols-1):
    if inner and c==inner-1:continue
    a=r*cols+c;b=a+1;d=a+cols;e=d+1
    for x,y in [(a,b),(b,e),(e,a),(a,d),(d,e)]:edges.add(tuple(sorted((x,y))))
   if inner:
    a=r*cols+inner-1;b=r*cols;d=a+cols;e=b+cols
    for x,y in [(a,b),(b,e),(e,a),(a,d),(d,e)]:edges.add(tuple(sorted((x,y))))
  edges=list(edges)
  for frame,pose in enumerate(clip['frames'][:-1]):
   apply_pose(rig,pose);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);center=rig.pose.bones['pelvis'].head
   points=[Vector((data[frame*stride+i],-data[frame*stride+i+2],data[frame*stride+i+1]))for i in range(0,stride,3)];start=[p.copy()for p in points]
   directions=[Vector((p.x-center.x,p.y-center.y,0)).normalized()for p in points]
   # Resolve locally; a pelvis-centred radial envelope incorrectly joins the
   # two legs into one silhouette and can inflate the hem by tens of cm.
   for iteration in range(16):
    shifts=[Vector((0,0,0))for _ in points];hits=0
    for k,p in enumerate(points):
     near,n,_,dist=tree.find_nearest(p)
     if (p-near).dot(n)<.004:
      shift=near+n*.005-p
      if shift.length<.04:shifts[k]=shift
    for a,b in edges:
     p=points[a];q=points[b];delta=q-p;length=delta.length
     if length<.0001:continue
     hit,n,_,travel=tree.ray_cast(p+delta.normalized()*.00005,delta.normalized(),length-.0001)
     if hit is None:continue
     hits+=1
     other,_,_,_=tree.ray_cast(q-delta.normalized()*.00005,-delta.normalized(),length-.0001)
     sample=(hit+other)*.5 if other is not None else hit
     near,n,_,dist=tree.find_nearest(sample);shift=near+n*.005-sample
     if shift.length>.04:continue
     for k in (a,b):
      if shift.length>shifts[k].length:shifts[k]=shift
    if not hits and max(s.length for s in shifts)<.0001:break
    for k,shift in enumerate(shifts):
     # The visible folded free edge stays on its authored front ray.
     if inner and k%cols==inner:
      d=directions[k];den=shift.normalized().dot(d)if shift.length else 0
      if den>.1:shift=d*(shift.length/den)
     points[k]+=shift
   for k,p in enumerate(points):
    worst=max(worst,(p-start[k]).length);i=frame*stride+k*3;data[i:i+3]=array.array('f',(p.x,p.z,-p.y))
   if frame%16==0:print('SURFACE_REPAIR',info['label'],style,frame,'remaining',hits,flush=True)
  data[-stride:]=data[:stride]
  print('MAX_REPAIR',info['label'],style,worst,flush=True)
  assert worst<.07,('Repair changes silhouette excessively',info['label'],style,worst)
  outputs[style]=data
 for style,data in outputs.items():(ROOT/'assets'/files[style]).write_bytes(data.tobytes())
 (ROOT/'assets'/info['file']).write_bytes(outputs.get('pouch',next(iter(outputs.values()))).tobytes())
print('SURFACE_REPAIR_READY',flush=True)
