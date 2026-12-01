import bpy,sys,math
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'source'))
from prepare_actor import prepare_actor
from recorded_motion import apply_pose
rig,body,shirt,clips,height,scene,cam=prepare_actor()
for label in ['Chair','Floor','Jump','Vault']:
 clip=next(c for c in clips if c['label']==label);assert not clip['loop'];assert len(clip['frames'])>60
 if label in ['Floor','Vault']:
  lows=[]
  for pose in clip['frames'][::4]:
   apply_pose(rig,pose);bpy.context.view_layer.update();lows.append(min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices))
  print('AUTHORED_GROUND_MIN_M',label,min(lows),flush=True);assert min(lows)>-.005,'Authored body passes below ground'
 if label=='Floor':
  apply_pose(rig,clip['frames'][round(.85*(len(clip['frames'])-1))]);bpy.context.view_layer.update()
  assert rig.pose.bones['pelvis'].head.z<.3
  assert rig.pose.bones['foot_l'].head.x<rig.pose.bones['foot_r'].head.x,'Ankles must cross'
  assert rig.pose.bones['calf_l'].head.x>rig.pose.bones['calf_r'].head.x,'Knees must open outward'
  assert rig.pose.bones['ball_l'].head.x<rig.pose.bones['foot_l'].head.x-.02,'Left toes must point toward opposite knee'
  assert rig.pose.bones['ball_r'].head.x>rig.pose.bones['foot_r'].head.x+.02,'Right toes must point toward opposite knee'
  pelvis=rig.pose.bones['pelvis'].head;ev=body.evaluated_get(bpy.context.evaluated_depsgraph_get());butt=[v.co.z for v in ev.data.vertices if abs(v.co.x-pelvis.x)<.16 and pelvis.y<v.co.y<pelvis.y+.18 and pelvis.z-.25<v.co.z<pelvis.z]
  print('SEATED_BUTTOCK_CLEARANCE_M',min(butt),flush=True);assert min(butt)<.03,'Seated hips float above mat'
 if label=='Jump':
  lows=[]
  for pose in clip['frames'][::3]:
   apply_pose(rig,pose);bpy.context.view_layer.update();lows.append(min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices))
  print('JUMP_FLIGHT_M',max(lows),flush=True);assert max(lows)>.15;assert min(lows)>-.005
 if label=='Vault':
  apply_pose(rig,clip['frames'][round(.4*(len(clip['frames'])-1))]);bpy.context.view_layer.update();left=rig.pose.bones['foot_l'].head;right=rig.pose.bones['foot_r'].head;hand=rig.pose.bones['hand_l'].head
  assert right.x+.08<left.x<hand.x-.08,'Through leg must pass between supporting palm and opposite foot'
  previous=1e6
  for pose in clip['frames']:
   apply_pose(rig,pose);bpy.context.view_layer.update();y=rig.pose.bones['pelvis'].head.y;assert y<=previous+.0001,'Vault body moves backward during passage';previous=y
  for fraction in [.22,.28,.34,.40,.44]:
   apply_pose(rig,clip['frames'][round(fraction*(len(clip['frames'])-1))]);bpy.context.view_layer.update();hand=rig.pose.bones['hand_l'].head
   error=(hand-__import__('mathutils').Vector((.33,-.07,.775))).length;print('VAULT_WRIST_CONTACT_ERROR_M',fraction,error,flush=True);assert error<.035
print('ACTIVITY_CONTACTS_PASS',flush=True)
