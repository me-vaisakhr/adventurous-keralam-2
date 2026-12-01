extends SceneTree
const Detail=preload("res://adventure/estate_jeep_detail.gd")
var game
var viewport:=SubViewport.new()
var scene:=Node3D.new()
var cam:=Camera3D.new()
var detailed:=Node3D.new()
var merged:Node3D
var folder:=OS.get_environment("AK_LOD_REVIEW")
var measurements:Array=[]
var max_hub_error:=0.
func _initialize()->void:call_deferred("run")

func run()->void:
	if DisplayServer.get_name()=="headless" or not "--test-session" in OS.get_cmdline_user_args():quit(2);return
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	var deadline:=Time.get_ticks_msec()+80000
	while not game.adventure_ready or not game.state.doorsFitted or game.state.jeep.top!="curtains-up":
		if Time.get_ticks_msec()>deadline:game.finish(2);return
		await process_frame
	await process_frame
	var jeep:Node3D=game.jeep
	var state:Dictionary=game.state.duplicate(true)
	game.set_process(false)
	game.part_highlight.clear()
	var detail=game.estate_jeep_detail
	if not detail:game.finish(2);return
	var transform_before:Transform3D=jeep.nodes.bonnet.transform
	var wheel_ids:Array=[]
	for key in ["FL","FR","RL","RR"]:wheel_ids.append(jeep.nodes[{"FL":"front_left_wheel","FR":"front_right_wheel","RL":"rear_left_wheel","RR":"rear_right_wheel"}[key]].get_instance_id())
	game.camera.global_position=jeep.global_position+Vector3.RIGHT*60
	detail.update(jeep,state,game.camera,true)
	if not detail.simplified:printerr("Far mode unavailable: ",state.jeep.windscreen);game.finish(3);return
	for part in detail.far_model.get_children():
		var a:Node3D=jeep.nodes[String(part.name)]
		max_hub_error=maxf(max_hub_error,a.global_position.distance_to(part.global_position))
	var changed:=state.duplicate(true)
	for key in ["bonnet","tailgate","doorLeft","doorRight","fuelCap","lights"]:
		changed[key]=true;detail.update(jeep,changed,game.camera,true)
		if detail.simplified or not detail.near_model.visible:game.finish(3);return
		changed[key]=false
	var near_position:Vector3=jeep.global_position+Vector3.RIGHT*5
	game.camera.global_position=near_position;detail.update(jeep,state,game.camera,true)
	changed.bonnet=true
	jeep.apply_state(changed,.25,game.scenery)
	if jeep.nodes.bonnet.transform.is_equal_approx(transform_before):printerr("Near bonnet failed to move");game.finish(3);return
	jeep.apply_state(state,1.,game.scenery)
	for node_id in wheel_ids:
		if not is_instance_id_valid(node_id):game.finish(3);return
	viewport.size=Vector2i(1000,640)
	viewport.transparent_bg=true
	viewport.world_3d=World3D.new()
	viewport.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	viewport.add_child(scene)
	scene.add_child(detailed)
	var world:=Environment.new()
	world.background_mode=Environment.BG_COLOR
	world.background_color=Color(0,0,0,0)
	world.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	world.ambient_light_color=Color.WHITE
	world.ambient_light_energy=.74
	viewport.world_3d.environment=world
	var sun:=DirectionalLight3D.new();scene.add_child(sun);sun.rotation_degrees=Vector3(-45,36,0);sun.shadow_enabled=true;sun.directional_shadow_max_distance=100.
	scene.add_child(cam);cam.fov=35.
	var from_world:=jeep.global_transform.affine_inverse()
	for origin:Node3D in [detail.near_model,jeep.gear_visual]:
		for part:MeshInstance3D in origin.find_children("*","MeshInstance3D",true,false):
			if not part.is_visible_in_tree() or not part.mesh or (part.layers&1)==0:continue
			var copy:=MeshInstance3D.new()
			copy.mesh=part.mesh;copy.material_override=part.material_override;copy.cast_shadow=part.cast_shadow
			for i in part.mesh.get_surface_count():copy.set_surface_override_material(i,part.get_surface_override_material(i))
			copy.visibility_range_end=part.visibility_range_end
			copy.visibility_range_end_margin=part.visibility_range_end_margin
			detailed.add_child(copy);copy.transform=from_world*part.global_transform
	merged=Detail.FAR.instantiate()
	scene.add_child(merged)
	for part in merged.get_children():part.transform=from_world*jeep.nodes[String(part.name)].global_transform
	game.hide()
	for amount in [6.,50.,80.]:
		for side in ["front","rear"]:
			var target:=Vector3(0,.95,0)
			var direction:=Vector3(.76,.33,-1 if side=="front" else 1).normalized()
			cam.position=target+direction*amount
			cam.look_at(target)
			var images:Array[Image]=[]
			var row:Dictionary={"distance_m":amount,"view":side}
			for name_tag in ["articulated","grouped"]:
				detailed.visible=name_tag=="articulated";merged.visible=not detailed.visible
				for i in 4:await RenderingServer.frame_post_draw
				var rid:=viewport.get_viewport_rid()
				row[name_tag+"_draws"]=RenderingServer.viewport_get_render_info(rid,RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE,RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME)
				row[name_tag+"_shadow_draws"]=RenderingServer.viewport_get_render_info(rid,RenderingServer.VIEWPORT_RENDER_INFO_TYPE_SHADOW,RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME)
				row[name_tag+"_primitives"]=RenderingServer.viewport_get_render_info(rid,RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE,RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)
				var im:=viewport.get_texture().get_image()
				row[name_tag+"_alpha_bounds"]=str(im.get_used_rect())
				images.append(im)
				if amount<=50:im.save_png(folder.path_join("%s-%dm-%s.png"%[side,int(amount),name_tag]))
			var counts:=Vector2i.ZERO
			for y in 640:
				for x in 1000:
					var a:=images[0].get_pixel(x,y).a>.4
					var b:=images[1].get_pixel(x,y).a>.4
					if a or b:counts.y+=1
					if a and b:counts.x+=1
			row.silhouette_iou=float(counts.x)/maxi(1,counts.y)
			measurements.append(row)
			print("ESTATE_LOD_CAPTURE ",JSON.stringify(row))
	var ground:=MeshInstance3D.new()
	var plane:=PlaneMesh.new();plane.size=Vector2(40,40);ground.mesh=plane
	var ground_paint:=StandardMaterial3D.new();ground_paint.albedo_color=Color(.85,.85,.85);ground_paint.roughness=1.
	ground.material_override=ground_paint;scene.add_child(ground);ground.position.y=-.025
	for model in [detailed,merged]:
		for part in model.get_children():
			if part.cast_shadow!=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF:part.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
			else:part.hide()
	var target:=Vector3(0,.8,0)
	cam.position=target+Vector3(.76,.55,-1).normalized()*50;cam.look_at(target)
	var shadow_images:Array[Image]=[]
	for model in [null,detailed,merged]:
		detailed.visible=model==detailed;merged.visible=model==merged
		for i in 5:await RenderingServer.frame_post_draw
		shadow_images.append(viewport.get_texture().get_image())
	var both:=0;var any_shadow:=0
	for y in 640:
		for x in 1000:
			var base:=shadow_images[0].get_pixel(x,y).get_luminance()
			var first:=base-shadow_images[1].get_pixel(x,y).get_luminance()>.035
			var second:=base-shadow_images[2].get_pixel(x,y).get_luminance()>.035
			if first or second:any_shadow+=1
			if first and second:both+=1
	var shadow_iou:=float(both)/maxi(1,any_shadow)
	var report:=FileAccess.open(folder.path_join("metal-comparison.json"),FileAccess.WRITE)
	report.store_string(JSON.stringify({"renderer":RenderingServer.get_current_rendering_method(),"driver":RenderingServer.get_current_rendering_driver_name(),"rows":measurements,"shadow_union_pixels_50m":any_shadow,"shadow_iou_50m":shadow_iou,"wheel_anchor_max_error_m":max_hub_error,"opened_bonnet_after_return":true,"wheel_nodes_survived":true},"  "))
	report.close()
	game.finish()
