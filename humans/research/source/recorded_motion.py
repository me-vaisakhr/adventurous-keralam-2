"""Retarget calibrated recorded joint segments; no synthesized walking curves."""
import bpy,math,json,sys
from pathlib import Path
from mathutils import Vector,Matrix,Quaternion
from asf_amc import skeleton,motion,forward
ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT.parents[3]/'work/humans/research/cmu'
CONVERT=Matrix(((1,0,0),(0,0,-1),(0,1,0)))

def frame_axes(y,z):
 y=y.normalized();z=z-y*z.dot(y)
 if z.length<1e-6:z=Vector((0,0,1))-y*y.z
 z.normalize();x=y.cross(z).normalized();z=x.cross(y).normalized()
 return Matrix((x,y,z)).transposed().to_quaternion()

def load_recording(subject,trial):
 bones,parents=skeleton(WORK/f'{subject}.asf');samples=motion(WORK/f'{subject}_{trial}.amc')
 sequence=[forward(bones,parents,s)for s in samples]
 return bones,sequence

def choose_cycle(sequence,label):
 lo,hi,short,long=(75,365,105,175)if label=='Walk' else (8,153,60,100)
 hi=min(hi,len(sequence)-2);features=[]
 for positions,rotations,starts in sequence:
  root=positions['root'];feature=[]
  for name in ['lfoot','rfoot','lwrist','rwrist','ltibia','rtibia','head']:
   p=(starts.get(name,positions[name])-root);weight=2 if 'foot'in name else 1
   feature.extend(v*weight for v in p)
  feature.append(root.y*3);features.append(feature)
 best=None
 for start in range(lo,hi-short):
  for end in range(start+short,min(start+long,hi)+1):
   cost=sum((a-b)**2 for a,b in zip(features[start],features[end]))
   cost+=.4*sum(((features[start+2][k]-features[start][k])-(features[end+2][k]-features[end][k]))**2 for k in range(len(features[0])))
   if best is None or cost<best[0]:best=(cost,start,end)
 print('RECORDED_CYCLE',label,best,flush=True)
 return best[1],best[2]

def prepare_clip(rig,body,label,subject,trial,start_end=None,preserve_travel=False,close_loop=True):
 bones,sequence=load_recording(subject,trial);start,end=start_end if start_end is not None else choose_cycle(sequence,label)
 # Retain all measured motion; only remove the linear travel for an in-place study.
 roots=[item[0]['root']for item in sequence[start:end+1]]
 front=Vector((0,0,0))
 for p,r,s in sequence[start:end+1]:
  if preserve_travel:front+=(s['lfemur']-s['rfemur']).cross(p['thorax']-s['thorax']).normalized()
  else:front+=r['root']@Vector((0,0,1))
 front.y=0;front.normalize();heading=Vector((0,0,1)).rotation_difference(front).inverted().to_matrix()
 turn=CONVERT@heading
 ratio=sum(rig.data.bones[n].length for n in ['thigh_l','calf_l'])/(bones['lfemur']['length']+bones['ltibia']['length'])
 mean_y=sum(p.y for p in roots)/len(roots)
 rest={b.name:b.matrix_local.copy()for b in rig.data.bones};local={b.name:(rest[b.parent.name].inverted()@rest[b.name])if b.parent else rest[b.name]for b in rig.data.bones}
 def target_dir(a,b):return rig.data.bones[b].head_local-rig.data.bones[a].head_local
 align={}
 for side in ['l','r']:
  upper=target_dir('upperarm_'+side,'lowerarm_'+side);lower=target_dir('lowerarm_'+side,'hand_'+side);normal=upper.cross(lower)
  align['upperarm_'+side]=frame_axes(upper,normal).inverted()@rest['upperarm_'+side].to_quaternion()
  align['lowerarm_'+side]=frame_axes(lower,normal).inverted()@rest['lowerarm_'+side].to_quaternion()
  align['hand_'+side]=frame_axes(lower,normal).inverted()@rest['hand_'+side].to_quaternion()
  upper=target_dir('thigh_'+side,'calf_'+side);lower=target_dir('calf_'+side,'foot_'+side);normal=upper.cross(lower)
  if normal.length<.001:normal=Vector((1,0,0))
  align['thigh_'+side]=frame_axes(upper,normal).inverted()@rest['thigh_'+side].to_quaternion()
  align['calf_'+side]=frame_axes(lower,normal).inverted()@rest['calf_'+side].to_quaternion()
  for name in ['foot_','ball_']:
   direction=rest[name+side].to_quaternion()@Vector((0,1,0))
   align[name+side]=frame_axes(direction,direction.cross(Vector((1,0,0)))).inverted()@rest[name+side].to_quaternion()
 frames=[];source_frames=[]
 indices=list(range(start,end+1,2))
 if indices[-1]!=end:indices.append(end)
 source_ground=min(min(p['ltoes'].y,p['rtoes'].y)for p,r,s in sequence[start:end+1])
 for index in indices:
  p,r,s=sequence[index];fraction=(index-start)/(end-start)
  translation=p['root']-roots[0].lerp(roots[-1],fraction);translation.y=p['root'].y-mean_y
  if preserve_travel:translation=p['root']-roots[0]
  shift=turn@translation*ratio
  source_rot={name:(turn@value@turn.inverted()).to_quaternion()for name,value in r.items()}
  goals={}
  for name,src in [('pelvis','root'),('spine_01','lowerback'),('spine_02','upperback'),('spine_03','thorax'),('neck_01','lowerneck'),('head','head'),('clavicle_l','lclavicle'),('clavicle_r','rclavicle')]:goals[name]=source_rot[src]@rest[name].to_quaternion()
  body_right=turn@(r['root']@Vector((1,0,0)))
  if preserve_travel:
   # Subjects have different capture-axis calibrations. Retarget the measured
   # anatomical segments instead of copying subject-specific torso axes.
   body_right=turn@(s['lfemur']-s['rfemur']);body_right.normalize()
   for name,src in [('pelvis','lowerback'),('spine_01','lowerback'),('spine_02','upperback'),('spine_03','thorax'),('neck_01','lowerneck'),('head','head')]:
    up=turn@(p[src]-s[src]);front=body_right.cross(up).normalized();rest_direction=rest[name].to_quaternion()@Vector((0,1,0));rest_alignment=frame_axes(rest_direction,Vector((0,-1,0))).inverted()@rest[name].to_quaternion();goals[name]=frame_axes(up,front)@rest_alignment
   for side in ['l','r']:
    name='clavicle_'+side;src=side+'clavicle';direction=turn@(p[src]-s[src]);rest_direction=rest[name].to_quaternion()@Vector((0,1,0));alignment=frame_axes(rest_direction,Vector((0,0,1))).inverted()@rest[name].to_quaternion();goals[name]=frame_axes(direction,turn@(p['thorax']-s['thorax']))@alignment
  for side in ['l','r']:
   upper=turn@(p[side+'humerus']-s[side+'humerus']);lower=turn@(p[side+'radius']-s[side+'radius']);normal=upper.cross(lower)
   if normal.length<.001:normal=body_right
   for name,direction in [('upperarm_',upper),('lowerarm_',lower),('hand_',lower)]:goals[name+side]=frame_axes(direction,normal)@align[name+side]
   upper=turn@(p[side+'femur']-s[side+'femur']);lower=turn@(p[side+'tibia']-s[side+'tibia']);normal=upper.cross(lower)
   if normal.length<.001:normal=body_right
   if normal.dot(body_right)<0:normal=-normal
   for name,direction in [('thigh_',upper),('calf_',lower)]:goals[name+side]=frame_axes(direction,normal)@align[name+side]
   for name,src in [('foot_',side+'foot'),('ball_',side+'toes')]:
    direction=turn@(p[src]-s[src]);goals[name+side]=frame_axes(direction,direction.cross(body_right))@align[name+side]
  desired={};pose={}
  for bone in rig.data.bones:
   parent=desired[bone.parent.name]if bone.parent else Matrix.Identity(4)
   inherited=parent@local[bone.name]
   q=goals.get(bone.name,inherited.to_quaternion())
   position=inherited.translation
   if bone.name=='pelvis':position=rest['pelvis'].translation+shift
   target=Matrix.LocRotScale(position,q,Vector((1,1,1)));basis=inherited.inverted()@target
   desired[bone.name]=target
   pose[bone.name]={'q':list(basis.to_quaternion()),'p':list(basis.translation)}
  frames.append(pose)
  # Actual recorded source, flattened travel but preserving measured balance.
  source_origin=roots[0].lerp(roots[-1],fraction);source_origin.y=source_ground
  points={name:list(turn@(position-source_origin)*ratio)for name,position in p.items()}
  source_frames.append(points)
 # Close only the small measured pose mismatch over the last 10% of this cycle.
 blend=max(3,round(len(frames)*.1))
 for k in range(blend if close_loop else 0):
  weight=(k+1)/blend;weight=weight*weight*(3-2*weight)
  frame=frames[len(frames)-blend+k]
  for name in frame:
   frame[name]['q']=list(Quaternion(frame[name]['q']).slerp(Quaternion(frames[0][name]['q']),weight))
   frame[name]['p']=list(Vector(frame[name]['p']).lerp(Vector(frames[0][name]['p']),weight))
 return {'label':label,'subject':subject,'trial':trial,'source_start':start,'source_end':end,'duration':(end-start)/120,'frames':frames,'source_frames':source_frames,'source_parents':{name:parent for name,parent in parents_for(subject).items()},'fps':60}

def parents_for(subject):return skeleton(WORK/f'{subject}.asf')[1]
def apply_pose(rig,pose):
 for name,value in pose.items():
  bone=rig.pose.bones[name];bone.rotation_mode='QUATERNION';bone.rotation_quaternion=Quaternion(value['q']);bone.location=Vector(value['p'])

def create_action(rig,clip):
 action=bpy.data.actions.new(('Authored 'if clip.get('provenance','').startswith('Authored')or clip['label']=='Standing'else 'Recorded ')+clip['label']);rig.animation_data_create();rig.animation_data.action=action
 for i,pose in enumerate(clip['frames']):
  apply_pose(rig,pose)
  for name,bone in rig.pose.bones.items():
   bone.keyframe_insert('rotation_quaternion',frame=1+i)
   if name=='pelvis':bone.keyframe_insert('location',frame=1+i)
 for layer in action.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for curve in bag.fcurves:
     for point in curve.keyframe_points:point.interpolation='LINEAR'
 return action
