extends RefCounted
# Arm lengths stay fixed. Only the reachable elbow/wrist pose changes near fabric.
static func outside_point(human:Node3D,position:Vector3,clearance:float) -> Vector3:
 var target:Vector3=position
 var rig:Skeleton3D=human.skeleton
 for cloth in [human.dynamic_cloth,human.dynamic_drape]:
  if cloth==null:continue
  var conversion:Transform3D=cloth.transform.affine_inverse()*rig.transform
  var point:Vector3=conversion*target
  var pelvis:Vector3=conversion*rig.get_bone_global_pose(rig.find_bone('pelvis')).origin
  var origin:=Vector3(pelvis.x,point.y,pelvis.z)
  var radial:Vector3=point-origin
  if radial.length()<.01:continue
  var direction:Vector3=radial.normalized();var boundary:float=-INF
  for k in range(0,cloth.indices.size(),3):
   var a:Vector3=cloth.points[cloth.indices[k]];var b:Vector3=cloth.points[cloth.indices[k+1]];var c:Vector3=cloth.points[cloth.indices[k+2]]
   if point.y<minf(a.y,minf(b.y,c.y)) or point.y>maxf(a.y,maxf(b.y,c.y)):continue
   var hit=Geometry3D.ray_intersects_triangle(origin,direction,a,b,c)
   if hit!=null:boundary=maxf(boundary,origin.distance_to(hit))
  if not is_inf(boundary) and radial.length()<boundary+clearance:
   target=conversion.affine_inverse()*(origin+direction*(boundary+clearance))
 return target
static func turn_bone(rig:Skeleton3D,bone:int,from:Vector3,to:Vector3) -> void:
 var parent:int=rig.get_bone_parent(bone)
 var parent_basis:Basis=rig.get_bone_global_pose(parent).basis.orthonormalized() if parent>=0 else Basis.IDENTITY
 var current:Basis=rig.get_bone_global_pose(bone).basis.orthonormalized()
 var delta:=Quaternion(from.normalized(),to.normalized())
 rig.set_bone_pose_rotation(bone,(parent_basis.inverse()*Basis(delta)*current).get_rotation_quaternion())
static func solve_arm(rig:Skeleton3D,side:String,target:Vector3) -> void:
 var upper:int=rig.find_bone('upperarm_'+side);var lower:int=rig.find_bone('lowerarm_'+side);var hand:int=rig.find_bone('hand_'+side)
 var shoulder:Vector3=rig.get_bone_global_pose(upper).origin
 var elbow:Vector3=rig.get_bone_global_pose(lower).origin
 var wrist:Vector3=rig.get_bone_global_pose(hand).origin
 var hand_basis:Basis=rig.get_bone_global_pose(hand).basis.orthonormalized()
 var l1:float=shoulder.distance_to(elbow);var l2:float=elbow.distance_to(wrist)
 var vector:Vector3=target-shoulder;var distance:float=clampf(vector.length(),absf(l1-l2)+.001,(l1+l2)*.995)
 var direction:Vector3=vector.normalized();target=shoulder+direction*distance
 var pole:Vector3=elbow-shoulder;pole-=direction*pole.dot(direction)
 var outward:=Vector3(1 if side=='l' else -1,0,.15)
 if pole.length()<.01:pole=outward-direction*outward.dot(direction)
 pole= (pole.normalized()+outward*.25).normalized()
 pole=(pole-direction*pole.dot(direction)).normalized()
 var along:float=(l1*l1-l2*l2+distance*distance)/(2*distance)
 var height:float=sqrt(maxf(0,l1*l1-along*along))
 var desired_elbow:Vector3=shoulder+direction*along+pole*height
 turn_bone(rig,upper,elbow-shoulder,desired_elbow-shoulder)
 elbow=rig.get_bone_global_pose(lower).origin;wrist=rig.get_bone_global_pose(hand).origin
 turn_bone(rig,lower,wrist-elbow,target-elbow)
 var parent_basis:Basis=rig.get_bone_global_pose(lower).basis.orthonormalized()
 rig.set_bone_pose_rotation(hand,(parent_basis.inverse()*hand_basis).get_rotation_quaternion())
static func apply(human:Node3D) -> void:
 var rig:Skeleton3D=human.skeleton
 for side in ['l','r']:
  for iteration in range(3):
   var hand:int=rig.find_bone('hand_'+side)
   var wrist:Vector3=rig.get_bone_global_pose(hand).origin
   var displacement:=Vector3.ZERO
   for name in ['hand_','middle_01_','middle_03_']:
    var point:Vector3=rig.get_bone_global_pose(rig.find_bone(name+side)).origin
    var radius:float=.035 if name=='middle_01_' else .028
    var correction:Vector3=outside_point(human,point,radius)-point
    if correction.length_squared()>displacement.length_squared():displacement=correction
   var elbow:Vector3=rig.get_bone_global_pose(rig.find_bone('lowerarm_'+side)).origin
   var forearm:Vector3=elbow.lerp(wrist,.7)
   var correction:Vector3=(outside_point(human,forearm,.038)-forearm)/.7
   if correction.length_squared()>displacement.length_squared():displacement=correction
   if displacement.length()<.001:break
   solve_arm(rig,side,wrist+displacement)
