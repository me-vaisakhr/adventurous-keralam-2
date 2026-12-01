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
	await shot('front',0,.06,3.0)
	await shot('three-quarter',.82,.22,3.8)
	await shot('stance-side',PI/2,.04,3.8)
	scene.focus_bay=true
	await shot('bonnet-buffers',.1,.70,2.5)
	scene.focus_bay=false
	scene.camera.projection=Camera3D.PROJECTION_PERSPECTIVE
	scene.distance=6.2
	await shot('front-perspective',0,.015,3.0)
	scene.camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	var v: Node3D = scene.jeep
	var aligned := true
	for i in range(2):
		var side: String = ['left','right'][i]
		var lens: MeshInstance3D = v.nodes['headlamp_lens_'+side]
		aligned = aligned and v.headlights[i].global_position.distance_to(lens.to_global(lens.get_aabb().get_center()))<.04
	scene.body_action('top')
	scene.body_action('door-left')
	scene.body_action('door-right')
	await create_timer(.5).timeout
	scene.body_action('windscreen')
	await shot('folded-screen',1.6,.15,3.8)
	var rests := 0
	var support_ok := true
	for name in v.nodes:
		if not String(name).begins_with('bonnet_screen_rest'):continue
		var rubber: MeshInstance3D = v.nodes[name]
		var centre: Vector3 = v.nodes.body.to_local(rubber.to_global(rubber.get_aabb().get_center()))
		rests+=1
		support_ok=support_ok and absf(centre.x)>.46 and centre.z< -1.50
	var folded: bool = scene.state.jeep.windscreen=='folded'
	print('FRONT_CHECK beam_aligned=',aligned,' rubber_rests=',rests,' folded=',folded,' front_corner_buffers=',support_ok)
	scene.finish(0 if aligned and rests==2 and folded and support_ok else 1)
