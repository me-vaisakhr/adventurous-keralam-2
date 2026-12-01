extends SceneTree
var scene: Node3D
func _initialize() -> void: call_deferred('run')
func shot(name: String, yaw: float, pitch: float, size: float) -> void:
	scene.yaw = yaw
	scene.pitch = pitch
	scene.camera.size = size
	await create_timer(1.5).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(ProjectSettings.globalize_path('res://studio-'+name+'.png'))
	print('STUDIO ',name)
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
	scene.scenery.visible = false
	for child in scene.get_children():
		if child is CanvasLayer: child.visible = false
	var env: Environment = scene.scenery.world_environment.environment
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color('#c1c7cb')
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color('#e1e8ed')
	env.ambient_light_energy = .6
	env.fog_enabled = false
	env.glow_enabled = false
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	var sky := ProceduralSkyMaterial.new()
	sky.sky_top_color = Color('#a8b9ce')
	sky.sky_horizon_color = Color('#d9e0e7')
	sky.ground_bottom_color = Color('#596371')
	sky.ground_horizon_color = Color('#d9e0e7')
	var sky_resource := Sky.new()
	sky_resource.sky_material = sky
	env.sky = sky_resource
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-42,-35,0)
	key.light_energy = 1.6
	key.light_color = Color('#fff5e6')
	key.shadow_enabled = true
	key.light_angular_distance = 2.5
	scene.add_child(key)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-25,140,0)
	fill.light_energy = .6
	fill.light_color = Color('#d9e7ff')
	scene.add_child(fill)
	var floor_mesh := MeshInstance3D.new()
	var mesh := PlaneMesh.new()
	mesh.size = Vector2(80,80)
	floor_mesh.mesh = mesh
	var m := StandardMaterial3D.new()
	m.albedo_color = Color('#8a9094')
	m.roughness = .9
	floor_mesh.material_override = m
	scene.add_child(floor_mesh)
	scene.camera.attributes = null
	scene.camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	scene.distance = 10
	await shot('three-quarter',.82,.22,3.8)
	await shot('front',0,.06,3.0)
	await shot('side',PI/2,.03,3.8)
	await shot('rear',PI,.12,3.5)
	scene.body_action('tailgate')
	await shot('rear-gate-open',PI,.12,3.5)
	scene.body_action('rear-curtain')
	await shot('rear-gate-open-curtain-rolled',PI+.12,.20,3.8)
	scene.body_action('tailgate')
	scene.body_action('rear-curtain')
	await shot('interior',1.6,.38,2.5)
	scene.body_action('curtains')
	await shot('open-canvas',.82,.24,3.8)
	scene.body_action('bonnet')
	await shot('bonnet',.5,.45,3.8)
	scene.finish()
