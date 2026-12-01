"""Correct capture-axis artifacts while retaining the recorded action and root travel."""
import bpy,math,copy
from mathutils import Vector,Quaternion,Matrix
from recorded_motion import apply_pose
from motion_ik import capture

def smooth(t):t=max(0,min(1,t));return t*t*(3-2*t)
def finish_recorded(rig,body,clip,standing):
 apply_pose(rig,standing);bpy.context.view_layer.update();foot_rest={s:rig.pose.bones['foot_'+s].matrix.to_quaternion()for s in ['l','r']}
 for i,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();phase=i/(len(clip['frames'])-1)
  for side in ['l','r']:
   names=['upperarm_'+side,'lowerarm_'+side,'hand_'+side];world={name:rig.pose.bones[name].matrix.to_quaternion()for name in names}
   # The source clavicle axis is not the target clavicle axis. Keeping a
   # neutral local shoulder girdle removes the false vertical shoulder spike.
   clav=rig.pose.bones['clavicle_'+side];clav.rotation_quaternion=Quaternion(standing[clav.name]['q']);bpy.context.view_layer.update();capture(pose,[clav])
   for name in names:
    bone=rig.pose.bones[name];bone.matrix=Matrix.LocRotScale(bone.head.copy(),world[name],Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[bone])
   pitch=0
   if clip['label']=='Jump':pitch=math.radians(22)*smooth((phase-.13)/.16)*(1-smooth((phase-.62)/.18))
   foot=rig.pose.bones['foot_'+side];foot.matrix=Matrix.LocRotScale(foot.head.copy(),Quaternion((1,0,0),pitch)@foot_rest[side],Vector((1,1,1)));bpy.context.view_layer.update();capture(pose,[foot]);pose['ball_'+side]['q']=standing['ball_'+side]['q'][:]
 # Finish the action in a resolved neutral stance, not an arbitrary capture cut.
 end=copy.deepcopy(clip['frames'][-1]);target=copy.deepcopy(standing);target['pelvis']['p'][:2]=end['pelvis']['p'][:2]
 for i in range(1,31):
  t=smooth(i/30);pose={name:{'q':list(Quaternion(end[name]['q']).slerp(Quaternion(target[name]['q']),t)),'p':list(Vector(end[name]['p']).lerp(Vector(target[name]['p']),t))}for name in end};clip['frames'].append(pose);clip['source_frames'].append(copy.deepcopy(clip['source_frames'][-1]))
 for i,pose in enumerate(clip['frames']):
  apply_pose(rig,pose);bpy.context.view_layer.update();low=min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices);flight=0
  if clip['label']=='Jump':
   points=clip['source_frames'][i];flight=max(0,min(points[n][2]for n in ['lfoot','rfoot','ltoes','rtoes'])-.035)
  pelvis=rig.pose.bones['pelvis'];m=pelvis.matrix.copy();m.translation.z+=.003+flight-low;pelvis.matrix=m;bpy.context.view_layer.update();capture(pose,[pelvis])
 clip['duration']=(len(clip['frames'])-1)/60;clip['loop']=False;clip.pop('folded',None);clip['provenance']+='; neutral shoulder/foot calibration and recovery'
