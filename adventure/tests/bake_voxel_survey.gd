extends SceneTree
func _initialize():call_deferred("run")
func run():
	var view:=SubViewport.new()
	view.size=Vector2i(512,512)
	view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	var scene:=Node3D.new()
	view.add_child(scene)
	var camera:=Camera3D.new()
	scene.add_child(camera)
	camera.position=Vector3(36,24,364)
	camera.look_at(Vector3(36,12,364),Vector3.FORWARD)
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=4
	var chunks=load("res://scripts/terrain_chunks.gd")
	chunks.enabled=true
	var terrain=load("res://scripts/estate_terrain.gd").install(scene,chunks.all()[0])
	terrain.set_camera(camera)
	terrain.material.shader_override_enabled=true
	var shader:Shader=terrain.material.shader_override
	shader.code=shader.code.replace("render_mode blend_mix","render_mode unshaded, blend_mix")
	for n in 24:await RenderingServer.frame_post_draw
	var im:=view.get_texture().get_image()
	im.save_png(ProjectSettings.globalize_path("res://assets/terrain/drain-bank-survey.png"))
	print("BAKED_VOXEL_SURVEY ",im.get_size()," ",im.get_pixel(256,256))
	quit()
