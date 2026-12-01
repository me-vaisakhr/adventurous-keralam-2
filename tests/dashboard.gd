extends SceneTree
func _initialize() -> void: call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	scene.set_process_input(false)
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		push_error('Simulation did not become ready')
		scene.finish(1)
		return
	await process_frame
	for child in scene.get_children():
		if child is CanvasLayer: child.visible=false
	scene.set_process(false)
	var v: Node3D = scene.jeep
	var dial: Node3D = v.nodes.speedometer_dial
	var face: MeshInstance3D = dial.get_child(0)
	var fitted: bool = face.position.z>.009 and face.mesh.size.x>.12
	v.dial.reading(32,88213.7)
	scene.camera.attributes=null
	scene.camera.projection=Camera3D.PROJECTION_PERSPECTIVE
	scene.camera.fov=48
	scene.camera.near=.02
	scene.camera.global_position=dial.to_global(Vector3(-.10,.06,.43))
	scene.camera.look_at(dial.global_position,Vector3.UP)
	await create_timer(1).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://studio-dashboard.png'))
	print('DASHBOARD_FITTED ',fitted)
	scene.finish(0 if fitted else 1)
