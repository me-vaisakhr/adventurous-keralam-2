extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene);scene.set_process_input(false)
	var deadline := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
	if scene.state.is_empty():scene.finish(1);return
	for child in scene.get_children():
		if child is CanvasLayer:child.visible=false
	scene.body_action('top')
	if scene.state.doorsFitted:scene.body_action('doors-fit')
	await create_timer(.7).timeout
	var v: Node3D = scene.jeep
	scene.yaw=.82;scene.pitch=.45;scene.distance=7
	await create_timer(1).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://open-doorless.png'))
	var ghosts := 0
	for name in v.nodes:
		var node: Node3D=v.nodes[name]
		if not node is MeshInstance3D or not node.is_visible_in_tree():continue
		var count := 0
		for p in node.mesh.get_faces():
			var at: Vector3=v.nodes.body.to_local(node.to_global(p))
			if at.y>1.70 and at.z>-.10:count+=1
		if count:
			print('OPEN_GHOST ',name,' vertices=',count);ghosts+=count
	var removed: bool=not v.nodes.door_left.visible and not v.nodes.door_right.visible
	scene.body_action('doors-fit');scene.body_action('door-left');scene.body_action('door-right')
	await create_timer(1).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://open-with-doors.png'))
	print('OPEN_BODY_CHECK top=',scene.state.jeep.top,' doorless=',removed,' ghosts=',ghosts)
	scene.finish(0 if removed and ghosts==0 else 1)
