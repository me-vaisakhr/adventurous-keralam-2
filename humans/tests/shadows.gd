extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://humans/studio.tscn') as PackedScene).instantiate();root.add_child(scene)
 scene.face_view=true;scene.focus=1.60;scene.distance=1.0;scene.yaw=.12;scene.update_camera()
 for mode in ['taa','hard']:
  root.use_taa=mode=='taa'
  for node in scene.get_children():
   if node is DirectionalLight3D:
    node.shadow_enabled=true
    node.light_angular_distance=2.5 if mode=='taa' else 0.0
    node.directional_shadow_max_distance=8.0;node.shadow_bias=.1;node.shadow_normal_bias=2.0
  await create_timer(.7).timeout
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://humans/face-'+mode+'.png'))
 quit()
