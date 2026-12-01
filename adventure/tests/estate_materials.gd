extends SceneTree
const World=preload("res://scripts/test_world.gd")
const Assets=preload("res://scripts/estate_house_materials.gd")
class Survey extends "res://scripts/scenery.gd":
	func _ready()->void:set_process(false)

func _initialize()->void:call_deferred("review")

func review()->void:
	var args:=OS.get_cmdline_user_args()
	var pilot:bool="--estate-pilot" in args
	var directory:=OS.get_environment("ESTATE_ART_OUTPUT")
	if directory.is_empty():directory=OS.get_user_data_dir().path_join("estate-material-review")
	DirAccess.make_dir_recursive_absolute(directory)
	if not await Assets.measure_textures():quit(1);return
	if "--memory-only" in args:quit();return
	World.Chunks.enabled=pilot
	var survey:=Survey.new()
	root.add_child(survey)
	var scene:=WorldEnvironment.new()
	var env:=Environment.new()
	env.background_mode=Environment.BG_SKY
	env.sky=Sky.new()
	env.sky.sky_material=ProceduralSkyMaterial.new()
	env.ambient_light_source=Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy=.72
	env.tonemap_mode=Environment.TONE_MAPPER_ACES
	scene.environment=env
	survey.add_child(scene)
	var sun:=DirectionalLight3D.new()
	sun.shadow_enabled=true
	survey.add_child(sun)
	var place:=Vector3(104,0,-27.1)
	survey.make_home(1,place)
	var home=survey.homes[1]
	var floor_mesh:=PlaneMesh.new()
	floor_mesh.size=Vector2(160,160)
	survey.mesh_node(floor_mesh,survey.material(Color("#777359")),place-Vector3.UP*.035)
	var camera:=Camera3D.new()
	survey.add_child(camera)
	var found:Dictionary={}
	for mat in home.estate_surfaces:found[mat.get_meta("estate_material")]=true
	if (pilot and found.size()!=4) or (not pilot and not found.is_empty()):
		push_error("Wrong house material count "+str(found))
		quit(1)
		return
	var prefix:="pilot" if pilot else "original"
	for light in ["morning","rain","dusk"]:
		match light:
			"morning":
				sun.rotation_degrees=Vector3(-32,-37,0);sun.light_energy=1.2;sun.light_color=Color("#ffefcf");env.ambient_light_energy=.75
			"rain":
				sun.rotation_degrees=Vector3(-48,-22,0);sun.light_energy=.31;sun.light_color=Color("#d6e2ec");env.ambient_light_energy=.63
			"dusk":
				sun.rotation_degrees=Vector3(-12,-68,0);sun.light_energy=.68;sun.light_color=Color("#faab77");env.ambient_light_energy=.33
		var wet:=.9 if light=="rain" else .12
		RenderingServer.global_shader_parameter_set("village_rain",.85 if light=="rain" else 0.)
		RenderingServer.global_shader_parameter_set("puddle_mm",16. if light=="rain" else 0.)
		for mat in home.estate_surfaces:mat.set_shader_parameter("wetness",wet)
		for view in ["doorstep","driver"]:
			camera.global_position=home.front+(Vector3(2.9,1.62,4.4) if view=="doorstep" else Vector3(-2.0,1.43,13.))
			camera.look_at(home.front+(Vector3(.3,1.15,-1.1) if view=="doorstep" else Vector3(0,1.55,-2.8)))
			for i in 5:await RenderingServer.frame_post_draw
			var status:=root.get_texture().get_image().save_png(directory.path_join("%s-%s-%s.png"%[prefix,light,view]))
			if status!=OK:quit(1);return
			if light=="morning" and view=="driver":
				for i in 20:
					camera.position.x+=.055
					camera.look_at(home.front+Vector3(0,1.55,-2.8))
					await RenderingServer.frame_post_draw
					root.get_texture().get_image().save_png(directory.path_join("%s-motion-%02d.png"%[prefix,i]))
	print("ESTATE_HOUSE_QA pilot=",pilot," materials=",found.keys()," views=6 motion_frames=20")
	quit()
