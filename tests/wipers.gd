extends SceneTree
func _initialize() -> void: call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene)
	var ready_deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<ready_deadline:await process_frame
	if scene.state.is_empty():
		push_error('Simulation did not become ready')
		scene.finish(1)
		return
	await process_frame
	scene.yaw = 0
	scene.pitch = .05
	scene.distance = 7
	scene.camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	scene.camera.size = 3.0
	scene.camera.attributes = null
	for child in scene.get_children():
		if child is CanvasLayer: child.visible = false
	var visual: Node3D = scene.jeep
	if not visual.nodes.has('wiper_blade_left'):
		push_error('Missing rebuilt parallel wiper blade assembly')
		scene.finish(1)
		return
	var pivot: Node3D = visual.nodes.wiper_left
	var parked := pivot.transform
	scene.body_action('wiper')
	await create_timer(.45).timeout
	var moving: bool = not pivot.transform.is_equal_approx(parked)
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://wiper-sweep.png'))
	scene.body_action('wiper')
	await create_timer(1.8).timeout
	var returned: bool = pivot.transform.is_equal_approx(parked)
	var normal := Vector3(0,-.16,1).normalized()
	var blade: MeshInstance3D = visual.nodes.wiper_blade_left
	var clearance := 0.0
	for vertex in blade.mesh.get_faces():
		var local: Vector3 = pivot.get_parent().to_local(blade.to_global(vertex))-pivot.position
		clearance = maxf(clearance,absf(local.dot(normal)))
	var planar: bool = clearance < .014
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://wiper-park.png'))
	print('WIPER_CHECK moves=',moving,' parks=',returned,' in_plane=',planar,' max_offset=',clearance)
	if not (moving and returned and planar): push_error('Wiper sweep, parking or glass-plane alignment failed')
	scene.finish(0 if moving and returned and planar else 1)
