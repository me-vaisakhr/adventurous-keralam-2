extends SceneTree
func _initialize() -> void:call_deferred('run')
func penetration(human:Node3D,point:Vector3,radius:float) -> float:
 var result:=0.0
 for cloth in [human.dynamic_cloth,human.dynamic_drape]:
  if cloth==null:continue
  var transform:Transform3D=cloth.transform.affine_inverse()*human.skeleton.transform
  var p:Vector3=transform*point
  var pelvis:Vector3=transform*human.skeleton.get_bone_global_pose(human.skeleton.find_bone('pelvis')).origin
  var center:=Vector3(pelvis.x,p.y,pelvis.z)
  var radial:Vector3=p-center
  if radial.length()<.01:continue
  var direction:Vector3=radial.normalized();var boundary:float=-INF
  for k in range(0,cloth.indices.size(),3):
   var a:Vector3=cloth.points[cloth.indices[k]];var b:Vector3=cloth.points[cloth.indices[k+1]];var c:Vector3=cloth.points[cloth.indices[k+2]]
   if p.y<minf(a.y,minf(b.y,c.y)) or p.y>maxf(a.y,maxf(b.y,c.y)):continue
   var hit=Geometry3D.ray_intersects_triangle(center,direction,a,b,c)
   if hit!=null:boundary=maxf(boundary,center.distance_to(hit))
  if not is_inf(boundary):result=maxf(result,boundary+radius-radial.length())
 return result
func run() -> void:
 var scene=load('res://humans/studio.tscn').instantiate();root.add_child(scene)
 await create_timer(.3).timeout
 var worst:=0.0;var failures:=0
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset);var human=scene.character;human.paused=true
  for clip in ['Idle','Walk','Jog','Talk','Interact']:
   human.set_motion(clip);human.player.advance(.3)
   var peak:=0.0
   for phase in [0.0,.25,.5,.75]:
    human.seek_motion(human.player.current_animation_length*phase);human._process(0)
    for i in range(8):
     human.dynamic_cloth.step(1.0/60.0)
     if human.dynamic_drape!=null:human.dynamic_drape.step(1.0/60.0)
    if human.has_method('update_hand_clearance'):human.update_hand_clearance()
    for side in ['l','r']:
     for name in ['hand_','middle_01_','middle_03_']:
      var p:Vector3=human.skeleton.get_bone_global_pose(human.skeleton.find_bone(name+side)).origin
      var depth:float=penetration(human,p,.025 if name=='middle_01_' else .018)
      peak=maxf(peak,depth)
      if depth>.008:failures+=1
   worst=maxf(worst,peak);print('HAND_CONTACT ',preset,' ',clip,' max_penetration_m=',peak)
 print('HAND_CONTACT passed=',failures==0,' failures=',failures,' worst_m=',worst)
 quit(0 if failures==0 else 1)
