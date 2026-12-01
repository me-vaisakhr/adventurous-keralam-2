extends SceneTree
var scene: Node
func _initialize() -> void: call_deferred('run')
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	var result := root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://'+name+'.png'))
	print('GALLERY ',name,' ',result)
func run() -> void:
	scene = (load('res://main.tscn') as PackedScene).instantiate()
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
		if child is CanvasLayer: child.visible = false
	scene.distance = 8.3
	scene.pitch = .45
	scene.yaw = .82
	await create_timer(2).timeout
	await shot('hero')
	scene.body_action('engine-view')
	scene.pitch = .72
	scene.yaw = .45
	await create_timer(2).timeout
	await shot('engine-bay')
	scene.body_action('bonnet')
	scene.body_action('door-left')
	scene.body_action('door-right')
	scene.body_action('tailgate')
	scene.set_view('inspect')
	scene.yaw = 3.8
	scene.distance = 5.9
	scene.pitch = .38
	await create_timer(2).timeout
	await shot('doors-and-padutha')
	scene.body_action('door-left')
	scene.body_action('door-right')
	scene.body_action('tailgate')
	scene.body_action('fuel-cap')
	scene.yaw = -1.4
	scene.pitch = .15
	scene.distance = 6.3
	await create_timer(2).timeout
	await shot('fuel-cap')
	scene.body_action('fuel-cap')
	scene.yaw = 1.5
	await create_timer(2).timeout
	await shot('side-exhaust')
	scene.body_action('weather')
	scene.lights = true
	scene.set_view('world')
	scene.distance = 8.4
	scene.pitch = .37
	scene.yaw = .6
	await create_timer(3).timeout
	await shot('monsoon')
	print('GALLERY_DONE')
	scene.finish()
