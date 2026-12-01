extends SceneTree
const Chunks=preload("res://scripts/terrain_chunks.gd")
const Renderer=preload("res://scripts/estate_terrain.gd")
func _initialize()->void:call_deferred("verify")
func verify()->void:
	var out:=OS.get_cmdline_user_args()[0]
	Chunks.enabled=true
	var bank=preload("res://adventure/voxel_bank.gd").new()
	if not bank.configure(Chunks.survey_height,OS.get_cmdline_user_args()[1]):quit(1);return
	Chunks.bank=bank
	var scene:=Node3D.new()
	root.add_child(scene)
	var camera:=Camera3D.new()
	scene.add_child(camera)
	camera.position=Vector3(36,24,364)
	camera.look_at(Vector3(36,12,364),Vector3.FORWARD)
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=7
	var sun:=DirectionalLight3D.new()
	scene.add_child(sun)
	sun.rotation_degrees=Vector3(-42,-33,0)
	var terrain=Renderer.install(scene,Chunks.all()[0])
	if not terrain:quit(1);return
	terrain.set_camera(camera)
	bank.attach(scene)
	RenderingServer.set_default_clear_color(Color("#e137be"))
	for n in 15:await RenderingServer.frame_post_draw
	var shown:=root.get_texture().get_image()
	shown.save_png(out.path_join("bank-visible.png"))
	bank.visual.hide()
	for n in 4:await RenderingServer.frame_post_draw
	var hidden:=root.get_texture().get_image()
	hidden.save_png(out.path_join("bank-hidden.png"))
	var center:=shown.get_size()/2
	var hole:=hidden.get_pixelv(center)
	var outside:=hidden.get_pixelv(center+Vector2i(0,int(hidden.get_height()*.42)))
	var sample:=shown.get_pixelv(center)
	print("VOXEL_RENDER driver=",RenderingServer.get_current_rendering_driver_name()," dimensions=",shown.get_size()," centre_bank=",sample," centre_without_bank=",hole," outside=",outside)
	quit(int(hole.r<hole.g*1.6 or hole.b<hole.g*1.6 or sample==hole or outside==hole))
