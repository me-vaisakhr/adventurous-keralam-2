extends SceneTree
func _initialize() -> void:call_deferred('run')
func bend(rig:Skeleton3D,a:String,b:String,c:String) -> float:
 var p:Vector3=rig.get_bone_global_pose(rig.find_bone(a)).origin
 var q:Vector3=rig.get_bone_global_pose(rig.find_bone(b)).origin
 var r:Vector3=rig.get_bone_global_pose(rig.find_bone(c)).origin
 return rad_to_deg(PI-(p-q).angle_to(r-q))
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 await create_timer(.4).timeout
 var passed:=true
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset)
  var human=scene.character;human.paused=true
  for clip in ['Idle','Walk','Jog','Talk','Interact']:
   human.set_motion(clip);human.player.advance(.3);human.seek_motion(0)
   var knee_max:=0.0;var elbow_max:=0.0
   var start:PackedVector3Array=human.dynamic_cloth.points.duplicate()
   var samples:int=ceili(human.player.current_animation_length*60)
   for frame in range(samples):
    human.player.advance(1.0/60.0);human.apply_fitted_pose();human._process(0)
    human.dynamic_cloth.step(1.0/60.0)
    if human.dynamic_drape!=null:human.dynamic_drape.step(1.0/60.0)
    for side in ['l','r']:
     knee_max=maxf(knee_max,bend(human.skeleton,'thigh_'+side,'calf_'+side,'foot_'+side))
     elbow_max=maxf(elbow_max,bend(human.skeleton,'upperarm_'+side,'lowerarm_'+side,'hand_'+side))
    for point in human.dynamic_cloth.points:
     if not point.is_finite() or point.length()>3:passed=false
   var cloth_shift:=0.0
   for i in range(start.size()):cloth_shift=maxf(cloth_shift,start[i].distance_to(human.dynamic_cloth.points[i]))
   passed=passed and knee_max<165 and elbow_max<165 and cloth_shift>.001
   scene.yaw=PI/2;scene.update_camera()
   await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+preset.split(' · ')[0].to_lower()+'-'+clip.to_lower()+'-mechanics.png'))
   print('MECHANICS ',preset,' ',clip,' knee_max_deg=',knee_max,' elbow_max_deg=',elbow_max,' cloth_shift_m=',cloth_shift,' solver_steps=',human.dynamic_cloth.simulation_steps)
   await process_frame
  var snapshot:PackedVector3Array=human.dynamic_cloth.points.duplicate()
  await create_timer(.1).timeout
  passed=passed and snapshot==human.dynamic_cloth.points
 print('MOTION_MECHANICS passed=',passed)
 quit(0 if passed else 1)
