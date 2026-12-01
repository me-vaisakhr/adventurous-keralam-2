"""Motion-specific folded drape around the posed thigh envelope.
An authored loft with offline anatomical/support contact correction, not a live cloth solver.
"""
import bpy,sys,json,array,math
import numpy as np
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
from actor_finish import lower_garment_collider
rig,body,shirt,clips,height,scene,cam=prepare_actor();collider=bpy.data.objects['AnatomicalCollider'];lower_garment_collider(collider,height)
meta=json.loads((ROOT/'assets/cloth-clips.json').read_text());cols=97;rows=49

def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def inside_mesh(tree,point):
 direction=Vector((1,.173,0)).normalized();origin=point+direction*.00001;hits=0
 for _ in range(16):
  hit,_,_,_=tree.ray_cast(origin,direction,4)
  if hit is None:break
  hits+=1;origin=hit+direction*.0001
 return hits%2==1
for clip in clips:
 if clip['label']not in ['Chair','Jump','Floor','Vault']:continue
 if '--clip' in sys.argv and clip['label']!=sys.argv[sys.argv.index('--clip')+1]:continue
 cache=array.array('f');previous=None;max_contact=0
 for frame,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();hips=[rig.pose.bones['thigh_'+s].head.copy()for s in ['l','r']];knees=[rig.pose.bones['calf_'+s].head.copy()for s in ['l','r']]
  axis=((knees[0]+knees[1])-(hips[0]+hips[1])).normalized();right=hips[0]-hips[1];right-=axis*right.dot(axis);right.normalize();front=axis.cross(right).normalized();points=[]
  waist_rotation=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted()
  thigh_rotation=Matrix((right,-front,right.cross(-front))).transposed().to_quaternion()
  for row in range(rows):
   t=row/(rows-1);returned=max(0,2*t-1);depth=2*t if t<=.5 else 2*(1-t)
   for col in range(cols):
    outer=col>=65;u=(col-65)/31 if outer else col/65;angle=1.43*u if outer else math.tau*u
    work_fold=clip['label']=='Vault'
    if work_fold:outer=False;u=col/(cols-1);angle=-1.5+(math.tau+1.52)*u;depth=t;returned=0
    d=depth+(.22*math.sin(math.pi*u)*returned if outer else 0);d=min(1,d)
    extent=.35 if work_fold else .90
    left=hips[0].lerp(knees[0],d*extent);rght=hips[1].lerp(knees[1],d*extent);center=(left+rght)*.5+Vector((0,0,.085*(1-d)))
    if work_fold:center.z=min(center.z,(hips[0].z+hips[1].z)*.5+.085-.29*d)
    section_rotation=waist_rotation.slerp(thigh_rotation,smooth(d)*(.2 if work_fold else 1));section_right=section_rotation@Vector((1,0,0));section_front=section_rotation@Vector((0,-1,0))
    width=abs((left-rght).dot(section_right))*.5+.106;thickness=.16-.025*d
    if work_fold:width=min(width,.27);thickness=.16+.015*d
    crease=.0025*math.sin(10*angle+2*d)*math.sin(math.pi*d)
    ease=(.009 if outer else .004*returned)+crease
    point=center+section_right*((width+ease)*math.sin(angle))+section_front*((thickness+ease)*math.cos(angle))
    points.append(point)
  ev=collider.evaluated_get(bpy.context.evaluated_depsgraph_get());tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],[list(p.vertices)for p in ev.data.polygons])
  for k,p in enumerate(points):
   # A small inertial blend softens contact switching without carrying the
   # garment independently of its body/root movement.
   if previous is not None:p=p.lerp(previous[k],.12)
   for iteration in range(2):
    near,n,_,distance=tree.find_nearest(p);signed=(p-near).dot(n)
    if signed<.004 and distance<.15 and (distance<.003 or inside_mesh(tree,p)):
     q=near+n*.006
     if inside_mesh(tree,q):q=near-n*.006
     max_contact=max(max_contact,(q-p).length);p=q
   p.z=max(p.z,.009)
   prop=clip.get('prop',{})
   if prop.get('kind')in ['chair','table']:
    x,z,y=prop['position'];center=Vector((x,-y,z-.022));half=Vector((prop.get('width',.52)/2+.004,prop.get('depth',.48)/2+.004,.026));local=p-center
    if all(abs(local[j])<half[j]for j in range(3)):
     j=min(range(3),key=lambda j:half[j]-abs(local[j]));p[j]=center[j]+math.copysign(half[j],local[j])
   points[k]=p
  previous=[p.copy()for p in points];cache.extend(v for p in points for v in [p.x,p.z,-p.y])
  if frame%90==0:print('ACTIVITY_DRAPE',clip['label'],frame,len(clip['frames']),flush=True)
 # Remove isolated offline contact switches with a bounded symmetric temporal
 # filter. Pose/root travel is retained; one-shot endpoints are held.
 values=np.asarray(cache,dtype=np.float32).reshape(len(clip['frames']),cols*rows,3);filtered=values.copy()
 filtered[1:-1]=(values[:-2]+2*values[1:-1]+values[2:])*.25
 filtered[2:-2]=(values[:-4]+4*values[1:-3]+6*values[2:-2]+4*values[3:-1]+values[4:])/16
 file=clip['label'].lower()+'-cloth.bin';(ROOT/'assets'/file).write_bytes(filtered.astype('<f4').tobytes())
 info={'label':clip['label'],'file':file,'cols':cols,'rows':rows,'frames':len(clip['frames']),'duration':(len(clip['frames'])-1)/60,'inner_columns':0 if clip['label']=='Vault'else 65,'folded':True,'kara_at_start':True,'loop':False,'construction':'secured-open-work-fold'if clip['label']=='Vault'else 'posed-thigh-envelope-drape','provenance':clip['provenance'],'prop':clip.get('prop',{}),'review_phase':clip.get('review_phase',.5),'maximum_contact_projection_m':max_contact};meta=[m for m in meta if m['label']!=clip['label']]+[info]
 print('ACTIVITY_DRAPE_READY',clip['label'],flush=True)
order=['Walk','Jog','Standing','Chair','Floor','Jump','Vault'];meta.sort(key=lambda m:order.index(m['label']));(ROOT/'assets/cloth-clips.json').write_text(json.dumps(meta,indent=2));print('ACTIVITY_DRAPE_ALL_READY',flush=True)
