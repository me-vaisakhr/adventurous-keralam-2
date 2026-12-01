"""Small periodic drift correction and anatomical penetration cleanup for cached cloth."""
import bpy,sys,json,array,math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
def inside_mesh(tree,point):
 direction=Vector((1,.173,.071)).normalized();origin=point+direction*.00001;hits=0
 for attempt in range(32):
  hit,normal,index,distance=tree.ray_cast(origin,direction,5)
  if hit is None:break
  hits+=1;origin=hit+direction*.0001
 return hits%2==1

metadata=json.loads((ROOT/'assets/cloth-clips.json').read_text());report=[];rawdir=ROOT/'source/cache-raw';rawdir.mkdir(exist_ok=True)
for info in metadata:
 if not info.get('loop',True):continue
 clip=next(c for c in clips if c['label']==info['label']);path=ROOT/'assets'/info['file'];rawpath=rawdir/info['file']
 if not rawpath.exists():rawpath.write_bytes(path.read_bytes())
 values=array.array('f');values.frombytes(rawpath.read_bytes());count=info['cols']*info['rows'];stride=count*3;n=info['frames'];assert len(values)==stride*n
 drift=[values[(n-1)*stride+i]-values[i]for i in range(stride)]
 rms=(sum(v*v for v in drift)/count)**.5;maximum=max(sum(drift[i+k]**2 for k in range(3))**.5 for i in range(0,stride,3))
 assert rms<.035,(info['label'],'raw seam too large',rms)
 assert maximum<.12,(info['label'],'local seam too large',maximum)
 corrections=0;worst=0;worst_sample=None;false_inside=0;layer_corrections=0;layer_worst=0;layer_sample=None
 for frame in range(n):
  apply_pose(rig,clip['frames'][frame]);bpy.context.view_layer.update();ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
  shirt_eval=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get());shirt_tree=BVHTree.FromPolygons([v.co.copy()for v in shirt_eval.data.vertices],[list(p.vertices)for p in shirt_eval.data.polygons])
  center=rig.pose.bones['pelvis'].head.copy()
  # A measured, smooth waist guide avoids contact-mode switching at the open hem.
  samples=[];sample_count=64;waist_origin=Vector((center.x,center.y,center.z+height*.044))
  for sample in range(sample_count):
   angle=sample*math.tau/sample_count;direction=Vector((math.sin(angle),-math.cos(angle),0));hit,normal,_,distance=shirt_tree.ray_cast(waist_origin,direction,.35)
   samples.append(distance if hit is not None and normal.dot(direction)>.15 and distance>.06 else None)
  valid=[i for i,value in enumerate(samples)if value is not None];assert valid,'Shirt waist has no usable contour'
  for sample,value in enumerate(samples):
   if value is None:
    left=next(samples[(sample-k)%sample_count]for k in range(1,sample_count)if samples[(sample-k)%sample_count]is not None)
    right=next(samples[(sample+k)%sample_count]for k in range(1,sample_count)if samples[(sample+k)%sample_count]is not None)
    samples[sample]=min(left,right)
  radii=[min(samples[(i-1)%sample_count],samples[i],samples[(i+1)%sample_count])for i in range(sample_count)]
  cycle_fraction=frame/(n-1)
  for vertex in range(count):
   offset=frame*stride+vertex*3;p=Vector((values[offset]-cycle_fraction*drift[vertex*3],-(values[offset+2]-cycle_fraction*drift[vertex*3+2]),values[offset+1]-cycle_fraction*drift[vertex*3+1]))
   near,normal,face,distance=tree.find_nearest(p);signed=(p-near).dot(normal)
   if signed<-.0005:
    if not inside_mesh(tree,p):false_inside+=1
    else:
     original=p.copy();candidate=near+normal*.001
     if inside_mesh(tree,candidate):candidate=near-normal*.001
     if inside_mesh(tree,candidate):
      exits=[]
      for direction in [Vector((1,0,0)),Vector((-1,0,0)),Vector((0,1,0)),Vector((0,-1,0)),Vector((0,0,1)),Vector((0,0,-1))]:
       hit,_,_,_=tree.ray_cast(p,direction,1)
       if hit is not None:
        exit_point=hit+direction*.001
        if not inside_mesh(tree,exit_point):exits.append(exit_point)
      assert exits,('No anatomical exit',frame,vertex)
      candidate=min(exits,key=lambda point:(point-p).length)
     p=candidate
     if (p-original).length>worst:worst=(p-original).length;worst_sample={"frame":frame,"vertex":vertex,"from":list(original),"to":list(p),"signed":signed}
     corrections+=1
   # Smooth material-space falloff: the tucked edge follows the measured waist,
   # while the free lower cloth retains its simulated motion.
   row=vertex//info['cols'];edge=min(row,info['rows']-1-row)if info.get('folded',False)and(not info.get('front_return_only',False)or vertex%info['cols']>=info['inner_columns'])else row
   falloff=max(0,min(1,(edge-3)/7));strength=1-falloff*falloff*(3-2*falloff)
   delta=p-Vector((center.x,center.y,p.z));radius=delta.length
   if strength>0 and radius>.0001:
    angle=math.atan2(delta.x,-delta.y)%math.tau;sample=angle/math.tau*sample_count;left=int(sample)%sample_count;angular_fraction=sample-int(sample)
    allowed=radii[left]*(1-angular_fraction)+radii[(left+1)%sample_count]*angular_fraction-.012
    if radius>allowed:
     candidate=p-delta.normalized()*(radius-allowed)*strength
     if not inside_mesh(tree,candidate):
      if (p-candidate).length>layer_worst:layer_worst=(p-candidate).length;layer_sample={"frame":frame,"row":row,"column":vertex%info["cols"],"from":list(p),"to":list(candidate)}
      layer_corrections+=1;p=candidate
   values[offset]=p.x;values[offset+1]=p.z;values[offset+2]=-p.y
 # Identical body pose at each endpoint makes an identical endpoint cache appropriate.
 values[(n-1)*stride:n*stride]=values[0:stride]
 print('CONTACT_DIAGNOSTIC',info['label'],'raw rms',rms,'raw max delta',maximum,'false inside',false_inside,'worst',worst_sample,flush=True)
 assert worst<.03,(info['label'],'penetration correction too large',worst)
 print('SHIRT_LAYER_DIAGNOSTIC',info['label'],layer_worst,layer_sample,flush=True)
 # The returned work-fold edge starts farther out than the single-layer waist.
 # This is a bounded tuck corrective, independently checked in the native views.
 layer_limit=.08 if info.get('folded',False)else .05
 assert layer_worst<layer_limit,(info['label'],'shirt layering correction too large',layer_worst)
 path.write_bytes(values.tobytes());info.update(raw_seam_rms=rms,seam_rms=0.0,loop_conditioned=True,maximum_contact_cleanup=worst,maximum_shirt_layer_cleanup=layer_worst)
 report.append({'label':info['label'],'raw_loop_rms_m':rms,'maximum_raw_endpoint_difference_m':maximum,'contact_corrections':corrections,'maximum_contact_correction_m':worst,'loop_endpoint_rms_m':0,'shirt_layer_corrections':layer_corrections,'maximum_shirt_layer_correction_m':layer_worst})
 print('CLOTH_CONDITIONED',report[-1],flush=True)
(ROOT/'assets/cloth-clips.json').write_text(json.dumps(metadata,indent=2));(ROOT/'review/cloth-integrity.json').write_text(json.dumps(report,indent=2))
print('CLOTH_CONDITIONING_READY',flush=True)
