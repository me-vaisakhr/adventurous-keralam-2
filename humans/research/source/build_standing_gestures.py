"""Reference-driven relaxed arms and asymmetric arms-crossed upper-body poses."""
import bpy,sys,json,copy,math
from pathlib import Path
from mathutils import Vector,Quaternion,Matrix
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose,frame_axes
from motion_ik import solve_limb,capture
import array
rig,body,shirt,clips,h,scene,cam=prepare_actor();standing=next(c for c in clips if c['label']=='Standing')['frames'][0];apply_pose(rig,standing);bpy.context.view_layer.update();align={};neutralq={}
for side in ['l','r']:
 hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width)*(-1 if side=='l'else 1);align[side]=frame_axes(direction,normal).inverted()@hand.matrix.to_quaternion();neutralq[side]=hand.matrix.to_quaternion()
# Contrapposto: a small pelvic tilt gives one knee some slack while both soles
# stay planted. The cloth gets the same rigid waist transform, not extra volume.
old_pelvis=rig.pose.bones['pelvis'].matrix.copy();feet={s:rig.pose.bones['foot_'+s].head.copy()for s in ['l','r']};foot_rot={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']};stance=copy.deepcopy(standing);apply_pose(rig,stance);bone=rig.pose.bones['pelvis'];m=bone.matrix.copy();m.translation+=Vector((.012,0,-.004));m=Matrix.LocRotScale(m.translation,Quaternion((0,1,0),math.radians(-3))@m.to_quaternion(),Vector((1,1,1)));bone.matrix=m;bpy.context.view_layer.update();capture(stance,[bone]);waist_delta=m@old_pelvis.inverted()
spine=rig.pose.bones['spine_01'];spine.matrix=Matrix.LocRotScale(spine.head.copy(),Quaternion((0,1,0),math.radians(1.5))@spine.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(stance,[spine])
for side,sign in [('l',1),('r',-1)]:
 target=feet[side]+Vector((0,.025 if side=='r'else 0,0));pole=Vector((sign*.13,-.35,.46));capture(stance,solve_limb(rig,'thigh_'+side,'calf_'+side,'foot_'+side,target,pole,foot_rot[side],history={}))
result={}
for label in ['Relaxed','ArmsCrossed','OpenPalms','SoftFist']:
 pose=copy.deepcopy(stance);apply_pose(rig,pose);bpy.context.view_layer.update();errors=[];hands=[]
 for side,sign in [('l',1),('r',-1)]:
  if label=='Relaxed':target=Vector((sign*.235,-.065,.885));pole=Vector((sign*.31,.075,1.08));q=neutralq[side]
  elif label in ['OpenPalms','SoftFist']:
   target=Vector((sign*.245,-.29,1.13));pole=Vector((sign*.29,.06,1.04));q=frame_axes(Vector((0,0,1)),Vector((0,-1,0)))@align[side]
  else:
   target=Vector((-.055,-.115,1.14))if side=='l'else Vector((.055,-.175,1.185));pole=Vector((sign*.23,-.11,1.075 if side=='l'else 1.15));q=frame_axes(Vector((-sign,.45,.10)),Vector((0,-1,0)))@align[side]
  capture(pose,solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target,pole,q,history={},transport_twist=True));hands.append(rig.pose.bones['hand_'+side].head.copy());errors.append((hands[-1]-target).length)
  # Reduce the old locomotion finger curl. Rest fingers wrap gently around the
  # opposite upper arm in the crossed pose, rather than forming two rigid fists.
  for name in pose:
   if name.endswith('_'+side)and name.startswith(('index_','middle_','ring_','pinky_')):
    q0=Quaternion(standing[name]['q']);angle=(0.0 if label=='OpenPalms'else math.radians({'01':55,'02':75,'03':40}[name.split('_')[1]])if label=='SoftFist'else min(math.radians(65),q0.angle*(3.0 if label=='ArmsCrossed'else 1.6)));q0=Quaternion(q0.axis,angle);rig.pose.bones[name].rotation_quaternion=q0;capture(pose,[rig.pose.bones[name]])
 if label in ['ArmsCrossed','SoftFist']:
  for side in ['l','r']:
   bpy.context.view_layer.update();hand=rig.pose.bones['hand_'+side];direction=rig.pose.bones['middle_01_'+side].head-hand.head;width=rig.pose.bones['index_01_'+side].head-rig.pose.bones['pinky_01_'+side].head;normal=direction.cross(width).normalized()*(-1 if side=='l'else 1);target=rig.pose.bones['index_02_'+side].head+normal*.014
   # Small anatomical CCD closes opposition around the index side, rather than
   # rotating every thumb around a guessed global axis (the old thumbs-up pose).
   for attempt in range(16):
    for joint in ['03','02','01']:
     bone=rig.pose.bones['thumb_'+joint+'_'+side];tip=rig.pose.bones['thumb_03_'+side].tail.copy();a=tip-bone.head;b=target-bone.head
     if min(a.length,b.length)<1e-6:continue
     delta=a.normalized().rotation_difference(b.normalized());angle=min(delta.angle,math.radians(6));q=Quaternion(delta.axis,angle);bone.matrix=Matrix.LocRotScale(bone.head.copy(),q@bone.matrix.to_quaternion(),Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
 result[label]={'pose':pose,'max_target_error_m':max(errors),'hand_separation_m':(hands[0]-hands[1]).length,'reference':'User standing/arms-crossed photographs, 26 November'}
# Export a paired standing motion and waist-transformed caches for this stance.
folder=R/'assets/gesture-standing';folder.mkdir(exist_ok=True)
base_clip=copy.deepcopy(next(c for c in clips if c['label']=='Standing'));base_clip['frames']=[result['Relaxed']['pose'],result['Relaxed']['pose']];base_clip['provenance']='Authored relaxed reference stance';(R/'assets/gesture-standing-motion.json').write_text(json.dumps(base_clip,separators=(',',':')))
for mode in ['long','folded']:
 profile=json.loads((R/'assets'/('physical-contacts/Standing-long.json'if mode=='long'else 'wardrobe/Standing-folded.json')).read_text());paths={profile['file'],*profile.get('fold_variants',{}).values()};converted={}
 for file in paths:
  raw=array.array('f');raw.frombytes((R/'assets'/file).read_bytes());out=array.array('f')
  for i in range(0,len(raw),3):
   original=Vector((raw[i],-raw[i+2],raw[i+1]));t=max(0,min(1,(original.z-.12)/(.96-.12)));t=t*t*(3-2*t);p=original.lerp(waist_delta@original,t);out.extend((p.x,p.z,-p.y))
  name=mode+'-'+Path(file).name;(folder/name).write_bytes(out.tobytes());converted[file]='gesture-standing/'+name
 profile['file']=converted[profile['file']]
 if 'fold_variants'in profile:profile['fold_variants']={k:converted[v]for k,v in profile['fold_variants'].items()}
 profile.update(motion_file='gesture-standing-motion.json',validated_contacts=False,stance_revision=15);profile.pop('validation',None);(folder/('Standing-'+mode+'.json')).write_text(json.dumps(profile,indent=2))
(R/'assets/standing-gestures.json').write_text(json.dumps(result,separators=(',',':')));print('STANDING_GESTURES_READY',[(n,v['max_target_error_m'])for n,v in result.items()],flush=True)

# Apply the evaluated-surface hand fit after rebuilding the authored poses.
import runpy
runpy.run_path(str(R/"source/refine_crossed_hands.py"),run_name="__main__")
runpy.run_path(str(R/"source/build_crossed_transition.py"),run_name="__main__")
