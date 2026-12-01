extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 await create_timer(.4).timeout
 var human=scene.character
 var passed:=true
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset);await process_frame
  var female:bool=preset.begins_with('Asha')
  passed=passed and human.active_sex==(1 if female else 0) and human.meshes.size()==9
  var wrap:=false;var drape:=false;var moustache:=false
  for mesh in human.meshes:
   if String(mesh.name).begins_with('Mundu'):wrap=human.dynamic_cloth.visible
   if String(mesh.name).begins_with('Neriyathu'):drape=human.dynamic_drape!=null and human.dynamic_drape.visible
   if String(mesh.name).begins_with('Moustache'):moustache=mesh.visible
  passed=passed and wrap and drape==female and moustache==(not female)
  var skeleton:Skeleton3D=human.skeleton
  var thigh:=skeleton.find_bone('thigh_l')
  human.set_motion('Walk');human.player.advance(.3)
  var before:=skeleton.get_bone_pose_rotation(thigh)
  await create_timer(.2).timeout
  var animated:bool=before.angle_to(skeleton.get_bone_pose_rotation(thigh))>.03
  passed=passed and animated
  scene.timeline_dragging=true;scene.motion_timeline.value=.5;scene.timeline_dragging=false
  var paused_time:float=human.player.current_animation_position
  await process_frame
  var cloth_phase:float=human.cloth_materials[0].material.get_shader_parameter('motion_phase')
  await create_timer(.1).timeout
  var cloth_paused:bool=is_equal_approx(cloth_phase,float(human.cloth_materials[0].material.get_shader_parameter('motion_phase')))
  passed=passed and cloth_paused
  var scrubbed:bool=human.paused and absf(human.player.current_animation_position-paused_time)<.001
  passed=passed and scrubbed
  human.playback_rate=.5;human.seek_motion(0);human.paused=false
  await create_timer(.2).timeout
  var rate_ok:bool=human.player.current_animation_position>.05 and human.player.current_animation_position<.16
  passed=passed and rate_ok
  print('KERALA_ACTOR female=',female,' wrap=',wrap,' drape=',drape,' moustache=',moustache,' clip_motion=',animated,' scrub_pause=',scrubbed,' cloth_paused=',cloth_paused,' half_speed=',rate_ok)
  human.playback_rate=1;human.set_motion('Idle')
 var path:='res://humans/tests/profile-female.json'
 scene.save_profile(path);scene.apply_preset('Ravi · shirt & mundu');scene.load_profile(path)
 var female_saved:bool=human.active_sex==1 and int(scene.config.sex)==1 and not bool(scene.config.moustache)
 passed=passed and female_saved
 DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
 print('KERALA_RUNTIME passed=',passed,' female_profile=',female_saved)
 scene.status.text='Drag to orbit · scroll to zoom'
 scene.yaw=.18;scene.focus=.94;scene.distance=3.6;scene.face_view=false;scene.update_camera()
 for name in scene.PRESETS:
  scene.apply_preset(name);human.paused=false;human.set_motion('Idle')
  await create_timer(.4).timeout
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+name.split(' · ')[0].to_lower()+'.png'))
 scene.apply_preset('Ravi · shirt & mundu');human.set_motion('Walk');scene.yaw=PI/2;scene.update_camera()
 await create_timer(.25).timeout
 await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/walk-side.png'))
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset);human.set_motion('Walk');human.player.advance(.25);human.paused=true
  for step in range(4):
   human.seek_motion(human.player.current_animation_length*step/4.0)
   await process_frame
   await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+preset.split(' · ')[0].to_lower()+'-walk-'+str(step)+'.png'))
 human.paused=false
 var tick=Time.get_ticks_usec();var durations:Array[float]=[]
 for i in range(60):
  await process_frame
  var now=Time.get_ticks_usec();durations.append((now-tick)/1000.0);tick=now
 var total:=0.0
 for duration in durations:total+=duration
 print('DRAPED_TIMING mean_ms=',total/durations.size(),' max_ms=',durations.max())
 quit(0 if passed else 1)
