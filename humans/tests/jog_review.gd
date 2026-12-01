extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=load('res://humans/studio.tscn').instantiate();root.add_child(scene)
 await create_timer(.3).timeout
 var passed:=true
 for preset in ['Ravi · shirt & mundu','Asha · set mundu']:
  scene.apply_preset(preset);var human=scene.character;human.paused=true
  human.set_motion('Jog');human.player.advance(.3)
  for phase in [0.0,.2,.45,.5,.7,.95]:
   human.seek_motion(human.player.current_animation_length*phase);human._process(0)
   for i in range(12):
    human.dynamic_cloth.step(1.0/60.0)
    if human.dynamic_drape!=null:human.dynamic_drape.step(1.0/60.0)
   human.update_hand_clearance()
   var low:float=INF
   for marker in human.actors[human.active_sex].sole_markers:
    var point:=Vector3.ZERO
    for influence in marker:point+=(human.skeleton.get_bone_global_pose(influence.bone)*influence.local)*float(influence.weight)
    low=minf(low,point.y*human.scale.y+human.position.y)
   var flight:bool=phase in [.45,.95]
   if flight:passed=passed and low>.01
   print('JOG_GROUND ',preset,' phase=',phase,' expected_flight=',flight,' sole_clearance_m=',low)
   scene.yaw=.3;scene.update_camera()
   await RenderingServer.frame_post_draw
   root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+preset.split(' · ')[0].to_lower()+'-jog-flight-'+str(roundi(phase*100))+'.png'))
   await process_frame
 print('JOG_REVIEW passed=',passed)
 quit(0 if passed else 1)
