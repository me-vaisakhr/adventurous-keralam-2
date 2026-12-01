extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=load('res://humans/studio.tscn').instantiate();root.add_child(scene)
 scene.apply_preset('Asha · set mundu');scene.yaw=.3;scene.update_camera()
 var human=scene.character;human.paused=true
 for phase in [0.0,.25,.5,.75]:
  human.set_motion('Jog');human.player.advance(.3);human.seek_motion(human.player.current_animation_length*phase);human._process(0)
  for i in range(12):human.dynamic_drape.step(1.0/60.0);human.dynamic_cloth.step(1.0/60.0)
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/asha-contact-'+str(roundi(phase*100))+'.png'))
  print('DRAPE_CONTACT phase=',phase,' attached_points=',human.dynamic_drape.surface_contacts.size())
  await process_frame
 quit()
