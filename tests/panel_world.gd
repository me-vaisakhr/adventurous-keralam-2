extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate();root.add_child(scene)
 var deadline=Time.get_ticks_msec()+20000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 scene.set_process(false)
 for child in scene.get_children():
  if child is CanvasLayer:child.visible=false
 var body:Node3D=scene.jeep.nodes.body
 var target:Vector3=body.to_global(Vector3(0,1.0,0))
 scene.camera.position=target+body.global_basis*Vector3(-5,.6,0)
 scene.camera.look_at(target,Vector3.UP);scene.camera.projection=Camera3D.PROJECTION_ORTHOGONAL;scene.camera.size=4.6;scene.camera.attributes=null
 var frame=scene.state.duplicate(true)
 for damaged in [false,true]:
  frame.jeep.body.dents=[{'along':-.8,'across':-.71,'height':1.0,'radius':.65,'depth':.2,'into':{'along':0,'across':1,'up':0}}] if damaged else []
  scene.jeep.apply_state(frame,.016,scene.scenery)
  while scene.jeep.get_node('VehicleDamage').is_busy():await process_frame
  await create_timer(.4).timeout
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://panel-world-'+('damaged' if damaged else 'clean')+'.png'))
 print('WORLD_PANEL_CAPTURED')
 scene.finish()
