extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 await create_timer(1).timeout
 if scene.character.meshes.is_empty() or scene.character.skeleton==null:push_error("Human failed to load");quit(1);return
 for name in scene.PRESETS:
  scene.apply_preset(name)
  await create_timer(.4).timeout
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/'+name.split(' · ')[0].to_lower()+'.png'))
 scene.apply_preset('Ravi · shirt & mundu');scene.face_view=true;scene.focus=1.60;scene.distance=1.0;scene.yaw=.12;scene.update_camera()
 await create_timer(.3).timeout
 await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/face.png'))
 scene.face_view=false;scene.focus=.94;scene.distance=3.6;scene.yaw=PI/2;scene.update_camera()
 scene.character.walking=true
 await create_timer(.25).timeout
 await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/walk-side.png'))
 print('HUMAN_REVIEW_CAPTURED')
 quit()
