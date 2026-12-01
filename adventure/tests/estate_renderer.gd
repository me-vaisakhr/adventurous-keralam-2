extends SceneTree
const World=preload("res://scripts/test_world.gd")
const Renderer=preload("res://scripts/estate_terrain.gd")
func _initialize()->void:
	call_deferred("verify")

func verify()->void:
	World.Chunks.enabled=true
	var scene:=Node3D.new()
	root.add_child(scene)
	var camera:=Camera3D.new()
	scene.add_child(camera)
	camera.position=Vector3(24,29,339)
	camera.look_at(Vector3(30,13,369))
	var sun:=DirectionalLight3D.new()
	scene.add_child(sun)
	sun.rotation_degrees=Vector3(-55,-24,0)
	var terrain=Renderer.install(scene,World.Chunks.all()[0])
	if not terrain:
		push_error("Missing Terrain3D runtime")
		quit(1)
		return
	terrain.set_camera(camera)
	for i in 12:await process_frame
	var worst:=0.
	for p in [Vector2(17,326),Vector2(23,349),Vector2(28.25,354.65),Vector2(32.5,377.7),Vector2(180.65,381.3)]:
		var h:float=terrain.data.get_surface_height(Vector3(p.x,0,p.y))
		if not is_finite(h):
			push_error("Missing Terrain3D sample at "+str(p))
			quit(1)
			return
		worst=maxf(worst,absf(h-World.height_at(p.x,p.y)))
	var road_error:=0.
	var field_error:=0.
	var chunk:Dictionary=World.Chunks.all()[0]
	for z in range(326,390):
		for x in range(-75,235):
			var v:=Vector3(x+.37,0,z+.53)
			var gap:=absf(terrain.data.get_surface_height(v)-World.height_at(v.x,v.z))
			field_error=maxf(field_error,gap)
			if chunk.surfaceIds[(z-326)*311+(x+75)]==1:road_error=maxf(road_error,gap)
	var has_hole:bool=terrain.data.get_control_hole(Vector3(17,0,325))
	print("ESTATE_RENDERER class=",terrain.get_class()," regions=",terrain.data.get_region_count()," max_height_error_m=",worst," outside_hole=",has_hole," collision=",terrain.collision.mode," road_grid_error_m=",road_error," full_grid_error_m=",field_error," driver=",RenderingServer.get_current_rendering_driver_name())
	if "--sweep" in OS.get_cmdline_user_args():
		for pass_name in ["outbound","return"]:
			var samples:Dictionary={"seam":[],"approach":[]}
			for step in 101:
				var z:=313.5+step*.25 if pass_name=="outbound" else 338.5-step*.25
				camera.position=Vector3(17,14,z)
				camera.look_at(Vector3(22,12,z+16))
				var start:=Time.get_ticks_usec()
				await RenderingServer.frame_post_draw
				var group:="seam" if absf(z-326)<=1.5 else "approach"
				samples[group].append((Time.get_ticks_usec()-start)/1000.)
			for group in samples:
				var times:Array=samples[group]
				times.sort()
				print("ESTATE_FRAME ",pass_name," ",group," count=",times.size()," median_ms=",times[times.size()/2]," p95_ms=",times[ceili(times.size()*.95)-1]," longest_ms=",times.back())
		camera.position=Vector3(24,29,339)
		camera.look_at(Vector3(30,13,369))
	for arg in OS.get_cmdline_user_args():
		if arg.ends_with(".png"):
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png(arg)
	quit(int(worst>.02 or road_error>.02 or not has_hole or terrain.collision.mode!=0))
