extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
	var scene := (load('res://main.tscn') as PackedScene).instantiate()
	root.add_child(scene);scene.set_process_input(false)
	var until := Time.get_ticks_msec()+15000
	while scene.state.is_empty() and Time.get_ticks_msec()<until:await process_frame
	if scene.state.is_empty():scene.finish(1);return
	var v: Node3D=scene.jeep
	if not v.nodes.has('cowl_vent_left') or not v.nodes.has('cowl_vent_right'):scene.finish(1);return
	var left: Transform3D=v.nodes.cowl_vent_left.transform
	var right: Transform3D=v.nodes.cowl_vent_right.transform
	scene.body_action('vent-left');await create_timer(.7).timeout
	var independent: bool=not v.nodes.cowl_vent_left.transform.is_equal_approx(left) and v.nodes.cowl_vent_right.transform.is_equal_approx(right)
	scene.body_action('vent-right');await create_timer(.7).timeout
	var both: bool=scene.state.vents.left and scene.state.vents.right and not v.nodes.cowl_vent_right.transform.is_equal_approx(right)
	scene.yaw=.95;scene.pitch=.28;scene.distance=5;scene.focus_bay=true
	scene.camera.attributes=null;scene.camera.projection=Camera3D.PROJECTION_ORTHOGONAL;scene.camera.size=2.25
	for child in scene.get_children():
		if child is CanvasLayer:child.visible=false
	await create_timer(.8).timeout;await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://cowl-vents-open.png'))
	scene.body_action('vent-left');scene.body_action('vent-right');await create_timer(.7).timeout
	var closed: bool=v.nodes.cowl_vent_left.transform.is_equal_approx(left) and v.nodes.cowl_vent_right.transform.is_equal_approx(right)
	print('VENT_CHECK independent=',independent,' both_open=',both,' closed=',closed)
	scene.finish(0 if independent and both and closed else 1)
