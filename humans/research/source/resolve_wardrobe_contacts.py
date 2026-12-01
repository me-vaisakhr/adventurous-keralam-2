"""Small, bounded skin-contact corrections on a stable coverage mesh.
Refuses to repair a misplaced garment by moving it more than six centimetres.
"""
import bpy,sys,json,array,math,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,h,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,h);backup=R/'source/pre-contact-11';backup.mkdir(exist_ok=True)
for path in sorted((R/'assets/wardrobe').glob('*.json')):
 c=json.loads(path.read_text())
 if not c.get('secured_wrap'):continue
 if '--clip'in sys.argv and c['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 clip=next(x for x in clips if x['label']==c['label']);assert c['motion_digest']==hashlib.sha256(json.dumps(clip['frames'],separators=(',',':')).encode()).hexdigest(),'Stale motion cache';cols=c['cols'];rows=c['rows'];inner=c['inner_columns'];stride=cols*rows*3;source=R/'assets'/c['file'];original=backup/(source.stem+'-'+str(c['support_revision'])+'.bin')
 if not original.exists():original.write_bytes(source.read_bytes())
 values=array.array('f');values.frombytes(original.read_bytes());edges=set()
 for row in range(rows-1):
  for col in range(cols):
   if col==inner-1:b=row*cols
   elif col==cols-1:continue
   else:b=row*cols+col+1
   a=row*cols+col
   for i,j in [(a,b),(a,b+cols),(a,a+cols),(b,b+cols)]:edges.add(tuple(sorted((i,j))))
 edges=list(edges);worst=0;remaining=0
 for frame,pose in enumerate(clip['frames'][:-1]if c.get('loop')else clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);pts=[Vector((values[frame*stride+i],-values[frame*stride+i+2],values[frame*stride+i+1]))for i in range(0,stride,3)];start=[p.copy()for p in pts]
  for iteration in range(18):
   shifts=[Vector()for p in pts];hits=0
   for k,p in enumerate(pts):
    near,n,_,distance=tree.find_nearest(p)
    if near is not None and (p-near).dot(n)<.004:
     shift=near+n*.006-p
     if shift.length<.045:shifts[k]=shift
   for a,b in edges:
    d=pts[b]-pts[a];length=d.length
    if length<.0001:continue
    direction=d/length;hit,_,_,_=tree.ray_cast(pts[a]+direction*.00005,direction,length-.0001)
    if hit is None:continue
    hits+=1;other,_,_,_=tree.ray_cast(pts[b]-direction*.00005,-direction,length-.0001);sample=(hit+other)*.5 if other is not None else hit;near,n,_,distance=tree.find_nearest(sample);shift=near+n*.006-sample
    if shift.length>.045:continue
    for k in [a,b]:
     if shift.length>shifts[k].length:shifts[k]=shift
   if not hits and max(s.length for s in shifts)<.0001:break
   for k,shift in enumerate(shifts):pts[k]+=shift;pts[k].z=max(.006,pts[k].z)
  remaining+=hits
  for k,p in enumerate(pts):
   worst=max(worst,(p-start[k]).length);i=frame*stride+k*3;values[i:i+3]=array.array('f',(p.x,p.z,-p.y))
  if frame%60==0:print('CONTACT_REPAIR',path.stem,frame,'remaining',hits,'max_m',round(worst,4),flush=True)
 assert worst<.065,('Contact correction exceeds six cm; garment needs rebuilding',path.stem,worst)
 if c.get('loop'):values[-stride:]=values[:stride]
 temp=source.with_suffix('.tmp');temp.write_bytes(values.tobytes());temp.replace(source);c['contact_correction_max_m']=worst;c['contact_edge_remainders']=remaining;path.write_text(json.dumps(c,indent=2));print('CONTACT_PROFILE_READY',path.stem,'remaining',remaining,'max',worst,flush=True)
print('WARDROBE_CONTACT_REPAIR_READY',flush=True)
