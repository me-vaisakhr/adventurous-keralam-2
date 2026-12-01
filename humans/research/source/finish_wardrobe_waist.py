"""Keep only the hidden original tuck beneath the shirt; retain simulated free cloth."""
import bpy,sys,json,array,math,shutil
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height);raw=ROOT/'source/wardrobe-raw';raw.mkdir(exist_ok=True)
for path in sorted((ROOT/'assets/wardrobe').glob('*.json')):
 info=json.loads(path.read_text())
 if not info.get('solver'):continue
 if '--exclude' in sys.argv and info['label']==sys.argv[sys.argv.index('--exclude')+1]:continue
 if '--clip' in sys.argv and info['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 clip=next(c for c in clips if c['label']==info['label']);source=ROOT/'assets'/info['file'];backup=raw/source.name
 if not backup.exists():shutil.copyfile(source,backup)
 values=array.array('f');values.frombytes(backup.read_bytes());original=array.array('f',values);cols=info['cols'];rows=info['rows'];stride=cols*rows*3;worst=0;assert len(values)==stride*len(clip['frames']),'Stale raw wardrobe cache'
 for frame,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons]);center=rig.pose.bones['pelvis'].head
  fitted_rows=list(range(4))
  if info['folded']:fitted_rows+=list(range(rows-3,rows))
  for row in fitted_rows:
   for col in range(cols):
    i=frame*stride+(row*cols+col)*3;p=Vector((values[i],-values[i+2],values[i+1]))
    if row>=rows-3:
     angle=math.atan2(p.x-center.x,-(p.y-center.y))
     if abs(angle)<.65 or p.z<center.z+.015:continue
    origin=Vector((center.x,center.y,p.z));d=p-origin
    if d.length<.0001:continue
    d.normalize();hit,n,_,_=tree.ray_cast(origin,d,.65)
    if hit is None or n.dot(d)<.1:continue
    q=hit+d*.003;worst=max(worst,(q-p).length);values[i:i+3]=array.array('f',(q.x,q.z,-q.y))
 # Filter the attachment correction separately: a ray can change triangles near a fold.
 # The physical free cloth receives a short symmetric anti-jitter filter, not a pose loft.
 fitted=array.array('f',values);count=len(clip['frames'])
 def sample(frame):
  return frame%(count-1) if info.get('loop') and count>1 else max(0,min(count-1,frame))
 correction_weights=[1,2,3,4,5,4,3,2,1]
 physical_weights=[1,2,3,2,1]
 for frame in range(count):
  for i in range(stride):
   correction=sum(w*(fitted[sample(frame+offset-4)*stride+i]-original[sample(frame+offset-4)*stride+i])for offset,w in enumerate(correction_weights))/25
   physical=sum(w*original[sample(frame+offset-2)*stride+i]for offset,w in enumerate(physical_weights))/9
   values[frame*stride+i]=physical+correction
 if info.get('loop'):values[(count-1)*stride:count*stride]=values[:stride]
 source.write_bytes(values.tobytes());info['temporal_conditioning']='five-frame physical filter; nine-frame attachment correction';info['hidden_tuck_fitted']=True;info['max_tuck_fit_m']=worst;path.write_text(json.dumps(info,indent=2));print('HIDDEN_WAIST_FIT',path.stem,worst,flush=True)
print('WARDROBE_WAIST_READY',flush=True)
