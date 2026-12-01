extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 await create_timer(.5).timeout
 var human=scene.character
 var passed:bool=human.meshes.size()==9 and human.skeleton!=null
 scene.sliders.Build.value=.7;scene.sliders.Shoulders.value=.4;scene.sliders.Height.value=1.85
 await process_frame;await process_frame
 for binding in human.bindings:
  if binding.kind!='hair':passed=passed and binding.material.transparency==BaseMaterial3D.TRANSPARENCY_DISABLED
 var matches:=0
 for mesh in human.meshes:
  for i in range(mesh.get_blend_shape_count()):
   if mesh.mesh.get_blend_shape_name(i)=='BuildPlus' and is_equal_approx(mesh.get_blend_shape_value(i),.7):matches+=1
 passed=passed and matches==9 and is_equal_approx(human.scale.x,1.85/human.native_height)
 scene.sliders.Arms.value=.5;scene.sliders.Legs.value=.5
 await process_frame;await process_frame
 var skeleton:Skeleton3D=human.skeleton
 var thigh:=skeleton.find_bone('thigh_l');var foot:=skeleton.find_bone('foot_l');var head:=skeleton.find_bone('head')
 passed=passed and skeleton.get_bone_global_pose(foot).origin.y<skeleton.get_bone_global_pose(head).origin.y-.8
 passed=passed and skeleton.get_bone_pose_scale(thigh).y>1.01
 var before:=skeleton.get_bone_pose_rotation(thigh);human.walking=true
 await create_timer(.25).timeout
 var animated:bool=before.angle_to(skeleton.get_bone_pose_rotation(thigh))>.05
 passed=passed and animated
 var path:='res://humans/tests/profile-roundtrip.json'
 scene.save_profile(path);scene.apply_preset('Asha · set mundu');scene.load_profile(path)
 var restored:bool=is_equal_approx(float(scene.config.Build),.7) and is_equal_approx(float(scene.config.Height),1.85) and is_equal_approx(float(scene.config.Arms),.5)
 passed=passed and restored
 DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
 scene.apply_preset('Ravi · shirt & mundu');human.set_motion('Idle')
 for i in range(45):await process_frame
 var frames:Array[float]=[];var tick=Time.get_ticks_usec()
 for i in range(60):
  if i%10==0:scene.sliders.Build.value=sin(i*.2)*.4
  await process_frame
  var now=Time.get_ticks_usec();frames.append((now-tick)/1000.0);tick=now
 var total:=0.0
 for duration in frames:total+=duration
 print('HUMAN_FRAME_TIMING mean_ms=',total/frames.size(),' max_ms=',frames.max())
 scene.apply_preset('Ravi · shirt & mundu')
 await create_timer(.3).timeout
 await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/ravi.png'))
 print('HUMAN_RUNTIME meshes=',human.meshes.size(),' matching_morphs=',matches,' animation=',animated,' save_roundtrip=',restored,' passed=',passed)
 quit(0 if passed else 1)
