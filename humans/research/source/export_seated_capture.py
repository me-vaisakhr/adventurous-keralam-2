"""Bake isolated static actors after palm/waist fitting. Normal actor is untouched."""
import bpy,sys,json,array,math,copy,hashlib,numpy as np
from pathlib import Path
from mathutils import Vector,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from seated_recording import recorded_seated_pose
from motion_ik import solve_limb,capture
from shirt_variants import make_shirt_variants
from shirt_front_tuck import tuck_shirt_front
mode='folded'if '--folded'in sys.argv else 'long';folder=R/'assets/seated-capture';profile=json.loads((folder/f'Floor-{mode}.json').read_text());rig,body,shirt,clips,h,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();align={}
for side in ['l','r']:
 hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;up=direction.cross(width)*(-1 if side=='l'else 1);q=hand.matrix.to_quaternion();align[side]=(frame_axes(direction,up).inverted()@q,q.inverted()@(direction*.6))
pose,provenance=recorded_seated_pose(rig,body,clips);a=array.array('f');a.frombytes((R/'assets'/profile.get('unpressed_file',profile['file'])).read_bytes());
if 'unpressed_file'not in profile:
 profile['unpressed_file']=f'seated-capture/floor-{mode}-unpressed.bin';(R/'assets'/profile['unpressed_file']).write_bytes(a.tobytes())
cols=profile['cols'];rows=profile['rows'];stride=cols*rows*3;points=[Vector((a[i],-a[i+2],a[i+1]))for i in range(0,stride,3)];faces=[]
for row in range(rows-1):
 for col in range(cols-1):
  k=row*cols+col;faces.extend([(k,k+1,k+1+cols),(k,k+1+cols,k+cols)])
cloth=BVHTree.FromPolygons(points,faces)
def surface(x,y):
 hit,n,_,_=cloth.ray_cast(Vector((x,y,2)),Vector((0,0,-1)),3)
 if hit is None:return None,None
 return hit,n if n.z>0 else -n
reports={}
for side,sign in [('l',1),('r',-1)]:
 for name in pose:
  if name.endswith('_'+side)and name.startswith(('index_','middle_','ring_','pinky_','thumb_')):pose[name]['q']=list(Quaternion((1,0,0,0)).slerp(Quaternion(standing[name]['q']),.12))
 apply_pose(rig,pose);bpy.context.view_layer.update();knee=rig.pose.bones['calf_'+side].head.copy();point,normal=surface(knee.x*.92,knee.y+.025);assert point is not None,'No cloth support beneath palm'
 samples=[]
 for dx in [-.025,0,.025]:
  for dy in [-.035,0,.035]:
   q,_=surface(point.x+dx,point.y+dy)
   if q is not None:samples.append(q)
 design=np.array([[q.x-point.x,q.y-point.y,1]for q in samples]);values=np.array([q.z for q in samples]);slope=np.linalg.lstsq(design,values,rcond=None)[0];normal=Vector((-slope[0],-slope[1],1)).normalized()
 direction=Vector((sign*.08,-1,0));direction-=normal*direction.dot(normal);rotation=frame_axes(direction,normal)@align[side][0];target=point+normal*.013-rotation@align[side][1];pole=Vector((sign*.50,.02,.20));hand_group=body.vertex_groups['hand_'+side].index;hand_groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and(g.name=='hand_'+side or g.name.startswith(('index_','middle_','ring_','pinky_','thumb_')))}
 for iteration in range(6):
  capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,rotation,history={}));bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());palm_gaps=[];all_gaps=[]
  for v in ev.data.vertices:
   weight=sum(g.weight for g in v.groups if g.group in hand_groups)
   if weight<.5:continue
   hit,_=surface(v.co.x,v.co.y)
   if hit is None:continue
   gap=v.co.z-hit.z;all_gaps.append(gap)
   if sum(g.weight for g in v.groups if g.group==hand_group)>.75:palm_gaps.append(gap)
  assert palm_gaps,'Palm sampling failed';palm=min(palm_gaps);minimum=min(all_gaps);shift=.001-palm;target.z+=shift
  if abs(shift)<.0003:break
 # Extend individual finger joints only where they would enter the cloth.
 # The palm stays supported; a curled fingertip must not lift the whole hand.
 for finger in ['index','middle','ring','pinky','thumb']:
  groups={g.index for g in body.vertex_groups if g.name in ([finger+'_01_'+side]if finger=='thumb'else [])+[finger+'_02_'+side,finger+'_03_'+side]}
  for attempt in range(24 if finger=='thumb'else 12):
   bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());gaps=[]
   for v in ev.data.vertices:
    if sum(g.weight for g in v.groups if g.group in groups)<.35:continue
    hit,_=surface(v.co.x,v.co.y)
    if hit is not None:gaps.append(v.co.z-hit.z)
   if not gaps or min(gaps)>=.0003:break
   for segment in ['01','02','03']:
    bone=rig.pose.bones.get(finger+'_'+segment+'_'+side)
    if bone is None:continue
    direction=(bone.tail-bone.head).normalized();axis=direction.cross(normal)
    if axis.length<.001:continue
    bone.matrix=Matrix.LocRotScale(bone.head.copy(),Quaternion(axis.normalized(),math.radians(1.2))@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
 bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());palm_gaps=[];all_gaps=[]
 for v in ev.data.vertices:
  if sum(g.weight for g in v.groups if g.group in hand_groups)<.5:continue
  hit,_=surface(v.co.x,v.co.y)
  if hit is None:continue
  all_gaps.append(v.co.z-hit.z)
  if v.co.z-hit.z<-.003:print('HAND_PENETRATION',side,v.index,v.co.z-hit.z,[(body.vertex_groups[g.group].name,round(g.weight,3))for g in v.groups if g.weight>.2],flush=True)
  if sum(g.weight for g in v.groups if g.group==hand_group)>.75:palm_gaps.append(v.co.z-hit.z)
 palm=min(palm_gaps);minimum=min(all_gaps)
 reports[side]={'plane_normal':list(normal),'palm_min_gap_m':palm,'hand_min_gap_m':minimum,'cloth_contact':list(point),'wrist':list(rig.pose.bones['hand_'+side].head),'elbow':list(rig.pose.bones['lowerarm_'+side].head),'shoulder':list(rig.pose.bones['upperarm_'+side].head)};print('SEATED_PALM',mode,side,reports[side],flush=True)
# Allow a small, bounded cloth indentation beneath supported hands instead
# of lifting a palm because a fingertip meets an individual fold.
apply_pose(rig,pose);bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());arm_names={'upperarm_l','upperarm_r','lowerarm_l','lowerarm_r','hand_l','hand_r'};arm_ids={g.index for g in body.vertex_groups if g.name in arm_names or g.name.startswith(('index_','middle_','ring_','pinky_','thumb_'))};leg_faces=[list(f.vertices)for f in ev.data.polygons if all(sum(g.weight for g in ev.data.vertices[j].groups if g.group in arm_ids)<.25 for j in f.vertices)];leg_tree=BVHTree.FromPolygons([v.co.copy()for v in ev.data.vertices],leg_faces);initial_z=[p.z for p in points]
for pressure_pass in range(5):
 changed=0
 for v in ev.data.vertices:
  if sum(g.weight for g in v.groups if g.group in arm_ids)<.5:continue
  hit,_,face,_=cloth.ray_cast(Vector((v.co.x,v.co.y,2)),Vector((0,0,-1)),3)
  if hit is None or hit.z<=v.co.z-.0005:continue
  depth=min(.004,hit.z-v.co.z+.0005)
  for j in faces[face]:
   support,_,_,_=leg_tree.ray_cast(Vector((points[j].x,points[j].y,1)),Vector((0,0,-1)),2)
   lower=max(.010,initial_z[j]-.006,support.z+.002 if support is not None else .010);new_z=max(lower,points[j].z-depth)
   if new_z<points[j].z:points[j].z=new_z;changed+=1
 cloth=BVHTree.FromPolygons(points,faces)
 if not changed:break
pressure=max(z-p.z for z,p in zip(initial_z,points));flat=array.array('f',(v for p in points for v in(p.x,p.z,-p.y)));(R/'assets'/profile['file']).write_bytes(flat.tobytes()*profile['frames']);profile['hand_pressure_limit_m']=.006;profile['hand_pressure_actual_m']=pressure
for side in ['l','r']:
 palm_id=body.vertex_groups['hand_'+side].index;groups={g.index for g in body.vertex_groups if g.name.endswith('_'+side)and(g.name=='hand_'+side or g.name.startswith(('index_','middle_','ring_','pinky_','thumb_')))};palm=[];all_gaps=[]
 for v in ev.data.vertices:
  if sum(g.weight for g in v.groups if g.group in groups)<.5:continue
  hit,_=surface(v.co.x,v.co.y)
  if hit is None:continue
  all_gaps.append(v.co.z-hit.z)
  if v.co.z-hit.z<-.003:print('HAND_PENETRATION',side,v.index,v.co.z-hit.z,[(body.vertex_groups[g.group].name,round(g.weight,3))for g in v.groups if g.weight>.2],flush=True)
  if sum(g.weight for g in v.groups if g.group==palm_id)>.75:palm.append(v.co.z-hit.z)
 # A final sub-3mm wrist correction can clear a thick thumb base while
 # retaining a supported palm; do not lift the hand by centimetres.
 lift=max(0,.0025-min(all_gaps))
 if lift<=.003 and min(palm)+lift<=.005 and lift>.00001:
  hand=rig.pose.bones['hand_'+side];target=hand.head.copy()+Vector((0,0,lift));sign=1 if side=='l'else -1
  capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,Vector((sign*.50,.02,.20)),hand.matrix.to_quaternion(),history={}))
  bpy.context.view_layer.update();ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());palm=[];all_gaps=[]
  for v in ev.data.vertices:
   if sum(g.weight for g in v.groups if g.group in groups)<.5:continue
   hit,_=surface(v.co.x,v.co.y)
   if hit is None:continue
   all_gaps.append(v.co.z-hit.z)
   if sum(g.weight for g in v.groups if g.group==palm_id)>.75:palm.append(v.co.z-hit.z)
  reports[side]['wrist']=list(rig.pose.bones['hand_'+side].head)
 reports[side]['palm_min_gap_m']=min(palm);reports[side]['hand_min_gap_m']=min(all_gaps);print('SEATED_HAND_CONTACT_FINAL',mode,side,reports[side],flush=True)
apply_pose(rig,pose);bpy.context.view_layer.update();rig.animation_data_clear()
variants=make_shirt_variants(shirt,rig)
for original in [shirt,*variants]:
 duplicate=original.copy();duplicate.data=original.data.copy();duplicate.name=original.name+'Folded';bpy.context.collection.objects.link(duplicate);tuck_shirt_front(duplicate)
body_ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());body_tree=BVHTree.FromPolygons([v.co.copy()for v in body_ev.data.vertices],[list(p.vertices)for p in body_ev.data.polygons])
def inside(point):
 direction=Vector((1,.173,.091)).normalized();origin=point+direction*.00001;hits=0
 for _ in range(24):
  hit,_,_,_=body_tree.ray_cast(origin,direction,3)
  if hit is None:break
  hits+=1;origin=hit+direction*.0001
 return hits%2==1
names=['StudyBody','StudyShirt','StudyShirtRolled','StudyShirtShort','StudyShirtFolded','StudyShirtRolledFolded','StudyShirtShortFolded','Eyes','Brows','Hair'];baked=[];shirt_adjustments={}
for name in names:
 original=bpy.data.objects[name];ev=original.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get());matrix=original.matrix_world.copy();inverse=matrix.inverted();maximum=0
 if name.startswith('StudyShirt'):
  for v in mesh.vertices:
   p=matrix@v.co;before=p.copy();near,n,_,distance=body_tree.find_nearest(p)
   if distance<.035 and(distance<.002 or inside(p)):
    p=near+n*.003
    if inside(p):p=near-n*.003
   waist=rig.pose.bones['pelvis'].head.z+.115
   if waist-.07<p.z<waist+.10 and abs(p.x)<.29:
    center=Vector((0,.06,p.z));radial=p-center;radial.z=0
    if radial.length>.05:
     radial.normalize();hit,_,_,_=cloth.ray_cast(center+radial, -radial,1.3)
     if hit is not None:
      cloth_distance=(hit-center).dot(radial);distance=(p-center).dot(radial)
      is_return_front=mode=='folded'and name.endswith('Folded')and p.y<-.04 and abs(p.x)<.17 and p.z>waist-.025
      if is_return_front:
       target=cloth_distance-.004
       if distance>target:p-=radial*min(.010,distance-target)
      elif distance<cloth_distance+.003:p+=radial*min(.010,cloth_distance+.003-distance)
   maximum=max(maximum,(p-before).length);v.co=inverse@p
  mesh.update();shirt_adjustments[name]=maximum
 original.name='__source_'+name;obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj);obj.matrix_world=matrix;baked.append(obj)
markers={}
for name,bone in [('FootL','foot_l'),('FootR','foot_r'),('ToeL','ball_l'),('ToeR','ball_r'),('KneeL','calf_l'),('KneeR','calf_r'),('WristL','hand_l'),('WristR','hand_r')]:
 position=rig.pose.bones[bone].head.copy();obj=bpy.data.objects.new('Seated'+name,None);bpy.context.collection.objects.link(obj);obj.location=position;baked.append(obj);markers[obj.name]=[position.x,position.z,-position.y]
bpy.ops.object.select_all(action='DESELECT')
for obj in baked:obj.select_set(True)
bpy.context.view_layer.objects.active=baked[0];filename=f'seated-capture-{mode}.glb';bpy.ops.export_scene.gltf(filepath=str(R/'assets'/filename),export_format='GLB',use_selection=True,export_apply=True,export_animations=False,export_morph=False)
reference={'pose':pose,'capture':provenance,'markers':markers,'palms':reports,'shirt_adjustments':shirt_adjustments};(folder/f'pose-{mode}.json').write_text(json.dumps(reference,indent=2));profile.update(hand_fit_source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),cloth_binary_sha256=hashlib.sha256((R/'assets'/profile['file']).read_bytes()).hexdigest(),actor_asset=filename,static_actor=True,static_pose_file=f'seated-capture/pose-{mode}.json',static_pose_digest=hashlib.sha256(json.dumps(pose,sort_keys=True,separators=(',',':')).encode()).hexdigest());(folder/f'Floor-{mode}.json').write_text(json.dumps(profile,indent=2));print('SEATED_CAPTURE_ACTOR_READY',mode,flush=True)
