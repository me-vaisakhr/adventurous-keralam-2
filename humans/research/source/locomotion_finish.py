"""Small arm wearing clearance and periodic head stabilization; retain source swing."""
import bpy,math
from mathutils import Vector,Quaternion,Matrix
from recorded_motion import apply_pose
from motion_ik import solve_limb,capture

def finish_locomotion(rig,clips):
 states=[]
 for obj in bpy.data.objects:
  if obj.type=='MESH':
   for modifier in obj.modifiers:states.append((modifier,modifier.show_viewport));modifier.show_viewport=False
 try:
  for clip in clips:
   if clip['label']not in ['Walk','Jog']:continue
   for pose in clip['frames'][:-1]:
    apply_pose(rig,pose);bpy.context.view_layer.update()
    rot=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted();right=rot@Vector((1,0,0))
    for side,sign in [('l',1),('r',-1)]:
     target=rig.pose.bones['hand_'+side].head+right*(sign*.035)
     bones=solve_limb(rig,'upperarm_'+side,'lowerarm_'+side,'hand_'+side,target);capture(pose,bones)
   clip['frames'][-1]={k:{'q':v['q'][:],'p':v['p'][:]}for k,v in clip['frames'][0].items()}
   if clip['label']=='Walk':
    orientations=[]
    for pose in clip['frames'][:-1]:
     apply_pose(rig,pose);bpy.context.view_layer.update();orientations.append(rig.pose.bones['head'].matrix.to_quaternion())
    weights=[1,8,28,56,70,56,28,8,1]
    for i,pose in enumerate(clip['frames'][:-1]):
     reference=orientations[i];values=[0.,0.,0.,0.]
     for k,w in enumerate(weights):
      q=orientations[(i+k-4)%len(orientations)].copy()
      if q.dot(reference)<0:q.negate()
      for j in range(4):values[j]+=q[j]*w
     q=Quaternion(values).normalized();apply_pose(rig,pose);bpy.context.view_layer.update();head=rig.pose.bones['head'];head.matrix=Matrix.LocRotScale(head.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[head])
    clip['frames'][-1]={k:{'q':v['q'][:],'p':v['p'][:]}for k,v in clip['frames'][0].items()}
   clip['hand_clearance_adjustment_m']=.035;clip['head_processing']='Periodic nine-tap orientation filter'if clip['label']=='Walk'else 'Retained source head motion'
 finally:
  for modifier,visible in states:modifier.show_viewport=visible
  bpy.context.view_layer.update()
 print('LOCOMOTION_FINISH_READY',flush=True)
