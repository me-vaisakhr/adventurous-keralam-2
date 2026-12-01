"""Length-preserving contact targets for the fixed actor."""
import bpy,math
from mathutils import Vector,Matrix,Quaternion
from recorded_motion import frame_axes

def solve_limb(rig,upper_name,lower_name,end_name,target,pole=None,end_rotation=None,history=None,transport_twist=False):
 upper=rig.pose.bones[upper_name];lower=rig.pose.bones[lower_name];end=rig.pose.bones[end_name]
 a=upper.head.copy();b=lower.head.copy();c=end.head.copy();uq=upper.matrix.to_quaternion();lq=lower.matrix.to_quaternion();eq=end.matrix.to_quaternion()if end_rotation is None else end_rotation
 l1=(b-a).length;l2=(c-b).length;delta=Vector(target)-a;distance=max(abs(l1-l2)+.001,min(delta.length,l1+l2-.001));direction=delta.normalized();target=a+direction*distance
 bend=(b-a)if pole is None else Vector(pole)-a;bend-=direction*bend.dot(direction)
 if bend.length<.001:
  bend=Vector((0,-1,0));bend-=direction*bend.dot(direction)
 bend.normalize()
 if history is not None and upper_name in history:
  previous=history[upper_name]-direction*history[upper_name].dot(direction)
  if previous.length>.001:
   previous.normalize();angle=math.atan2(direction.dot(previous.cross(bend)),previous.dot(bend));limit=history.get("__rate",math.radians(6));angle=max(-limit,min(limit,angle));bend=Quaternion(direction,angle)@previous
 if history is not None:history[upper_name]=bend.copy()
 along=(l1*l1-l2*l2+distance*distance)/(2*distance);height=max(0,l1*l1-along*along)**.5;knee=a+direction*along+bend*height
 if history is not None and not transport_twist:
  ra=rig.data.bones[upper_name].head_local;rb=rig.data.bones[lower_name].head_local;rc=rig.data.bones[end_name].head_local;reference=(rb-ra).cross(rc-rb).normalized();normal=(knee-a).cross(target-knee).normalized();align_u=frame_axes(rb-ra,reference).inverted()@rig.data.bones[upper_name].matrix_local.to_quaternion();align_l=frame_axes(rc-rb,reference).inverted()@rig.data.bones[lower_name].matrix_local.to_quaternion();q=frame_axes(knee-a,normal)@align_u
 else:q=(b-a).normalized().rotation_difference((knee-a).normalized())@uq
 if transport_twist and history is not None and history.get('__parallel',False):
  d=(knee-a).normalized();previous=history.get('direction:'+upper_name,(b-a).normalized());orientation=history.get('rotation:'+upper_name,uq);q=previous.rotation_difference(d)@orientation;history['direction:'+upper_name]=d.copy();history['rotation:'+upper_name]=q.copy()
 upper.matrix=Matrix.LocRotScale(a,q,Vector((1,1,1)));bpy.context.view_layer.update()
 q=frame_axes(target-knee,normal)@align_l if history is not None and not transport_twist else (c-b).normalized().rotation_difference((target-knee).normalized())@lq
 if transport_twist and history is not None and history.get('__parallel',False):
  d=(target-knee).normalized();previous=history.get('direction:'+lower_name,(c-b).normalized());orientation=history.get('rotation:'+lower_name,lq);q=previous.rotation_difference(d)@orientation;history['direction:'+lower_name]=d.copy();history['rotation:'+lower_name]=q.copy()
 lower.matrix=Matrix.LocRotScale(lower.head.copy(),q,Vector((1,1,1)));bpy.context.view_layer.update()
 end.matrix=Matrix.LocRotScale(end.head.copy(),eq,Vector((1,1,1)));bpy.context.view_layer.update()
 return [upper,lower,end]

def capture(pose,bones):
 for bone in bones:pose[bone.name]={'q':list(bone.rotation_quaternion),'p':list(bone.location)}
