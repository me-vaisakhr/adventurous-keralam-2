"""Authored neutral inspection pose; explicitly separate from recorded locomotion."""
import bpy,copy,math
from mathutils import Quaternion,Vector,Matrix
from recorded_motion import apply_pose

def add_standing_pose(rig,body,clips):
 walk=next(c for c in clips if c['label']=='Walk');a=walk['frames'][0];b=walk['frames'][(len(walk['frames'])-1)//2]
 pose={name:{'q':list(Quaternion(value['q']).slerp(Quaternion(b[name]['q']),.5)),'p':list(Vector(value['p']).lerp(Vector(b[name]['p']),.5))}for name,value in a.items()}
 for name in pose:
  if name=='pelvis'or name.startswith(('thigh_','calf_','foot_','ball_','toe_')):pose[name]={'q':[1,0,0,0],'p':[0,0,0]}
 apply_pose(rig,pose);bpy.context.view_layer.update()
 for side,sign in [('l',-1),('r',1)]:
  arm=rig.pose.bones['upperarm_'+side];q=Quaternion((0,1,0),sign*math.radians(7))@arm.matrix.to_quaternion()
  arm.matrix=Matrix.LocRotScale(arm.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update();pose[arm.name]={'q':list(arm.rotation_quaternion),'p':list(arm.location)}
 low=min(v.co.z for v in body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)
 matrix=rig.pose.bones['pelvis'].matrix.copy();matrix.translation.z+=.003-low;rig.pose.bones['pelvis'].matrix=matrix;bpy.context.view_layer.update();pose['pelvis']['p']=list(rig.pose.bones['pelvis'].location)
 clips.append({'label':'Standing','frames':[pose,copy.deepcopy(pose)],'source_frames':[walk['source_frames'][0],walk['source_frames'][0]],'source_parents':walk['source_parents'],'motion_processing':'Authored neutral inspection pose, not recorded motion'})
 print('STANDING_POSE_READY',flush=True)
