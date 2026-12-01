"""Garment-aware stride warping of measured motion, retaining joint lengths and timing."""
import bpy
from mathutils import Vector,Matrix
from recorded_motion import apply_pose

def _adapt_walk(rig,clips):
 for clip in clips:
  if clip['label']!='Walk' or clip.get('stride_adapted'):continue
  minima={side:1e9 for side in ['l','r']}
  for pose in clip['frames']:
   apply_pose(rig,pose);bpy.context.view_layer.update()
   for side in minima:minima[side]=min(minima[side],rig.pose.bones['foot_'+side].head.z)
  for pose in clip['frames']:
   apply_pose(rig,pose);bpy.context.view_layer.update()
   for side in ['l','r']:
    upper=rig.pose.bones['thigh_'+side];lower=rig.pose.bones['calf_'+side];foot=rig.pose.bones['foot_'+side]
    hip=upper.head.copy();knee=lower.head.copy();ankle=foot.head.copy();uq=upper.matrix.to_quaternion();lq=lower.matrix.to_quaternion();fq=foot.matrix.to_quaternion()
    target=ankle.copy();target.y=hip.y+(ankle.y-hip.y)*.90;target.x=hip.x+(ankle.x-hip.x)*1.0;target.z=minima[side]+(ankle.z-minima[side])*.90
    l1=(knee-hip).length;l2=(ankle-knee).length;delta=target-hip;d=min(delta.length,l1+l2-.0001);direction=delta.normalized();target=hip+direction*d
    a=(l1*l1-l2*l2+d*d)/(2*d);h=max(0,l1*l1-a*a)**.5
    # A nearly straight captured leg has an ill-conditioned bend plane.
    # Use the body's forward pole rather than amplifying noisy hyperextension.
    delta_rotation=rig.pose.bones['pelvis'].matrix.to_quaternion()@rig.data.bones['pelvis'].matrix_local.to_quaternion().inverted()
    preferred=delta_rotation@Vector((0,-1,0));preferred-=direction*preferred.dot(direction);preferred.normalize()
    pole=preferred
    new_knee=hip+direction*a+pole*h
    new_u=(new_knee-hip).normalized();new_l=(target-new_knee).normalized()
    q=(knee-hip).normalized().rotation_difference(new_u)@uq
    upper.matrix=Matrix.LocRotScale(hip,q,Vector((1,1,1)));bpy.context.view_layer.update()
    q=(ankle-knee).normalized().rotation_difference(new_l)@lq
    lower.matrix=Matrix.LocRotScale(lower.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update()
    foot.matrix=Matrix.LocRotScale(foot.head.copy(),fq,Vector((1,1,1)));bpy.context.view_layer.update()
    for bone in [upper,lower,foot]:pose[bone.name]={'q':list(bone.rotation_quaternion),'p':list(bone.location)}
  clip['frames'][-1]=clip['frames'][0].copy();clip['stride_adapted']=True
  clip['motion_processing']='Recorded walking timing and upper body, with two-bone IK with 90% recorded stride/clearance and original lateral placement'
  print('MUNDU_STRIDE_ADAPTED',clip['label'],len(clip['frames']),flush=True)


def adapt_walk(rig,clips):
 # Pose solving only needs the armature. Defer expensive clothing/skin evaluation until it finishes.
 states=[]
 for obj in bpy.data.objects:
  if obj.type=='MESH':
   for modifier in obj.modifiers:
    states.append((modifier,modifier.show_viewport));modifier.show_viewport=False
 try:_adapt_walk(rig,clips)
 finally:
  for modifier,visible in states:modifier.show_viewport=visible
  bpy.context.view_layer.update()
