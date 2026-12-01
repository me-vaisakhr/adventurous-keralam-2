"""Retarget CC0 Quaternius clips to each MPFB rig; export sampled bone deltas."""
import bpy,json,math,os
from pathlib import Path
from mathutils import Quaternion,Vector
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from garment_motion import pose as garment_pose
ROOT=Path(__file__).resolve().parents[1]
FEMALE=os.environ.get('HUMAN_VARIANT','male')=='female';stem='configurable-female' if FEMALE else 'configurable-human'
bpy.ops.wm.open_mainfile(filepath=str(ROOT/('source/'+stem+'.blend')))
target=next(o for o in bpy.data.objects if o.type=='ARMATURE');target.animation_data_clear()
for p in target.pose.bones:p.rotation_mode='QUATERNION';p.rotation_quaternion=Quaternion();p.location=(0,0,0);p.scale=(1,1,1)
source_path=ROOT/'source/motion/Quaternius_Standard.glb'
before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(source_path));source=next(o for o in set(bpy.data.objects)-before if o.type=='ARMATURE')
for track in source.animation_data.nla_tracks:track.mute=True
mapping={'pelvis':'DEF-hips','spine_01':'DEF-spine.001','spine_02':'DEF-spine.002','spine_03':'DEF-spine.003','neck_01':'DEF-neck','head':'DEF-head'}
for side,short in [('L','l'),('R','r')]:
 for dst,src in [('clavicle','shoulder'),('upperarm','upper_arm'),('lowerarm','forearm'),('hand','hand'),('thigh','thigh'),('calf','shin'),('foot','foot'),('ball','toe')]:mapping[dst+'_'+short]='DEF-'+src+'.'+side
 for dst,src in [('index','f_index'),('middle','f_middle'),('ring','f_ring'),('pinky','f_pinky'),('thumb','thumb')]:
  for i in range(1,4):mapping[f'{dst}_{i:02d}_{short}']=f'DEF-{src}.{i:02d}.{side}'
mapping={dst:src for dst,src in mapping.items()if src in source.data.bones}
rest={b.name:b.matrix_local.to_quaternion()for b in target.data.bones};source_rest={b.name:b.matrix_local.to_quaternion()for b in source.data.bones}
# Only retain axial roll differences; source and target may bind in T/A poses.
align={}
for dst,src in mapping.items():
 q=source_rest[src].inverted()@rest[dst];twist=Quaternion((q.w,0,q.y,0));twist.normalize();align[dst]=twist if dst.startswith(('upperarm','lowerarm','hand','thigh','calf','foot','ball')) else q
ratio=target.data.bones['pelvis'].head_local.z/source.data.bones['DEF-hips'].head_local.z
names=[bone.name for bone in target.data.bones if bone.name in mapping];clips={}
for label,source_name in [('Idle','Idle_Loop'),('Walk','Walk_Loop'),('Jog','Jog_Fwd_Loop'),('Talk','Idle_Talking_Loop'),('Interact','Interact')]:
 action=bpy.data.actions[source_name];source.animation_data.action=action
 if action.slots:source.animation_data.action_slot=action.slots[0]
 start,end=action.frame_range;duration=(end-start)/bpy.context.scene.render.fps;duration=(6.0 if label=='Idle' else 1.62 if FEMALE else 1.46) if label in ['Idle','Walk'] else (.84 if FEMALE else .78) if label=='Jog' else duration;count=max(2,round(duration*30)+1);frames=[];prev={};heave=[];offsets=[];contacts=[]
 for sample in range(count):
  frame=start+(end-start)*sample/(count-1);bpy.context.scene.frame_set(math.floor(frame),subframe=frame%1);bpy.context.view_layer.update()
  authored,offset,contact=garment_pose(target,label,duration*sample/(count-1),FEMALE,duration)
  desired={}
  rotations=[]
  for bone in target.data.bones:
   parent=desired[bone.parent.name]if bone.parent else Quaternion()
   local_rest=(bone.parent.matrix_local.inverted()@bone.matrix_local).to_quaternion()if bone.parent else rest[bone.name]
   if bone.name in mapping and bone.name.startswith(('index_','middle_','ring_','pinky_','thumb_')):
    srcbone=source.pose.bones[mapping[bone.name]]
    src_rest=(srcbone.parent.bone.matrix_local.inverted()@srcbone.bone.matrix_local).to_quaternion()
    src_pose=(srcbone.parent.matrix.inverted()@srcbone.matrix).to_quaternion()
    finger_delta=src_rest.inverted()@src_pose
    # Library idle hands are tightly clenched; keep a relaxed partial curl.
    finger_delta=Quaternion().slerp(finger_delta,.35 if label in ['Idle','Walk','Talk'] else 1.0)
    goal=parent@local_rest@finger_delta
   elif bone.name in mapping:goal=source.pose.bones[mapping[bone.name]].matrix.to_quaternion()@align[bone.name]
   else:goal=parent@local_rest
   if bone.name in authored:
    if label in ['Talk','Interact'] and bone.name.startswith(('upperarm_','lowerarm_','hand_','spine_','neck_','head')):
     # Keep the garment-aware planted base while retaining a restrained gesture.
     goal=authored[bone.name].slerp(goal,.48 if FEMALE else .62)
    else:goal=authored[bone.name]
   desired[bone.name]=goal
   if bone.name in mapping:
    q=(parent@local_rest).inverted()@goal
    if bone.name in prev and q.dot(prev[bone.name])<0:q.negate()
    prev[bone.name]=q.copy();rotations.append([round(q.x,6),round(q.y,6),round(q.z,6),round(q.w,6)])
  # Bone iteration order is the same as mapping insertion order.
  frames.append(rotations)
  heave.append(round(offset.z,6));offsets.append([round(offset.x,6),round(offset.z,6),round(-offset.y,6)]);contacts.append(contact)
 clips[label]={'source_clip':'AuthoredGarmentGait' if label in ['Idle','Walk','Jog'] else source_name,'garment_style':'ankle_length_wrap','duration':round(duration,6),'loop':label!='Interact','frames':frames,'heave':heave,'pelvis_offset':offsets,'contacts':contacts,'support_fraction':.4 if label=='Jog' else .64,'profile':'measured' if FEMALE else 'relaxed','retarget_method':'limb_axis_aligned'}
 print('RETARGETED',stem,label,count,'duration',duration,flush=True)
(ROOT/('assets/'+stem+'-motion.json')).write_text(json.dumps({'source':'Quaternius Universal Animation Library Standard','license':'CC0-1.0','sample_rate':30,'bones':names,'clips':clips},separators=(',',':')))
print('MOTION_DONE',stem,flush=True)
