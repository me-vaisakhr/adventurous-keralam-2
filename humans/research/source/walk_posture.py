"""Explicit artistic posture correction for relaxed walking; jogging is retained."""
import bpy,math
from mathutils import Vector,Matrix,Quaternion
from recorded_motion import apply_pose

def upright_walk(rig,clips):
 for clip in clips:
  if clip['label']!='Walk':continue
  lean=[];gaze=[]
  for pose in clip['frames'][:-1]:
   apply_pose(rig,pose);bpy.context.view_layer.update()
   d=rig.pose.bones['neck_01'].head-rig.pose.bones['pelvis'].head
   lean.append(math.atan2(-d.y,d.z))
   bone=rig.pose.bones['head'];rotation=bone.matrix.to_quaternion()@rig.data.bones['head'].matrix_local.to_quaternion().inverted()
   front=rotation@Vector((0,-1,0));gaze.append(math.atan2(front.z,math.hypot(front.x,front.y)))
  mean=sum(lean)/len(lean);correction=mean-math.radians(2.5)
  # Spine_01 starts above the pelvis; a small gain accounts for that lever arm.
  correction*=1.12
  head_mean=sum(gaze)/len(gaze)+correction
  # Keep a small downward gaze rather than forcing a frozen horizontal head.
  head_lift=max(0,min(math.radians(12),math.radians(-3)-head_mean))
  for pose in clip['frames']:
   apply_pose(rig,pose);bpy.context.view_layer.update()
   spine=rig.pose.bones['spine_01'];q=Quaternion((1,0,0),-correction)@spine.matrix.to_quaternion()
   spine.matrix=Matrix.LocRotScale(spine.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update()
   pose['spine_01']={'q':list(spine.rotation_quaternion),'p':list(spine.location)}
   if head_lift>0:
    head=rig.pose.bones['head'];q=Quaternion((1,0,0),-head_lift)@head.matrix.to_quaternion()
    head.matrix=Matrix.LocRotScale(head.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();pose['head']={'q':list(head.rotation_quaternion),'p':list(head.location)}
  clip['frames'][-1]=clip['frames'][0].copy()
  clip['posture_correction']={'source_mean_trunk_lean_degrees':math.degrees(mean),'backward_spine_adjustment_degrees':math.degrees(correction),'head_lift_degrees':math.degrees(head_lift),'purpose':'Relaxed upright walking; authored adjustment, not unmodified capture'}
  print('WALK_POSTURE',clip['posture_correction'],flush=True)
