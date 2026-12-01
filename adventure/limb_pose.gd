extends RefCounted
# Analytic two-bone targeting in skeleton space. Only rotations change: bone
# lengths and the connected skin remain intact, including unreachable targets.
static func solve(rig:Skeleton3D,upper_name:String,lower_name:String,end_name:String,target:Vector3,pole:Vector3)->float:
 var upper=rig.find_bone(upper_name);var lower=rig.find_bone(lower_name);var end=rig.find_bone(end_name)
 if mini(upper,mini(lower,end))<0:return INF
 var a=rig.get_bone_global_pose(upper);var b=rig.get_bone_global_pose(lower);var c=rig.get_bone_global_pose(end)
 var l1=a.origin.distance_to(b.origin);var l2=b.origin.distance_to(c.origin)
 var line=target-a.origin;var distance=clampf(line.length(),absf(l1-l2)+.001,l1+l2-.001)
 var direction=line.normalized()if line.length()>.0001 else Vector3.FORWARD
 var side=pole-a.origin;side-=direction*side.dot(direction)
 if side.length()<.0001:side=direction.cross(Vector3.RIGHT if absf(direction.x)<.8 else Vector3.UP)
 side=side.normalized()
 var along=(l1*l1+distance*distance-l2*l2)/(2*distance)
 var elbow=a.origin+direction*along+side*sqrt(maxf(0,l1*l1-along*along))
 var old_direction=(b.origin-a.origin).normalized();var new_direction=(elbow-a.origin).normalized()
 a.basis=(Basis(Quaternion(old_direction,new_direction))*a.basis).orthonormalized();set_global_rotation(rig,upper,a.basis)
 rig.force_update_all_bone_transforms()
 b=rig.get_bone_global_pose(lower);c=rig.get_bone_global_pose(end)
 var goal=a.origin+direction*distance
 b.basis=(Basis(Quaternion((c.origin-b.origin).normalized(),(goal-b.origin).normalized()))*b.basis).orthonormalized();set_global_rotation(rig,lower,b.basis)
 rig.force_update_all_bone_transforms()
 return rig.get_bone_global_pose(end).origin.distance_to(target)

static func set_global_rotation(rig:Skeleton3D,bone:int,rotation:Basis)->void:
 var parent=rig.get_bone_parent(bone);var parent_basis=rig.get_bone_global_pose(parent).basis.orthonormalized()if parent>=0 else Basis.IDENTITY
 var local=(parent_basis.inverse()*rotation.orthonormalized()).orthonormalized()
 rig.set_bone_pose_rotation(bone,local.get_rotation_quaternion())

static func set_global_position(rig:Skeleton3D,bone:int,position:Vector3)->void:
 var parent=rig.get_bone_parent(bone);var parent_pose=rig.get_bone_global_pose(parent)if parent>=0 else Transform3D.IDENTITY
 rig.set_bone_pose_position(bone,parent_pose.affine_inverse()*position)

static func frame(direction:Vector3,normal:Vector3)->Basis:
 var y=direction.normalized();var x=y.cross(normal).normalized()
 if x.length()<.001:x=y.cross(Vector3.RIGHT if absf(y.x)<.8 else Vector3.UP).normalized()
 return Basis(x,y,x.cross(y).normalized()).orthonormalized()
