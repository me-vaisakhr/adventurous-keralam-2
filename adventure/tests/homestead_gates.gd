extends SceneTree

func _initialize()->void:
	call_deferred("check_gates")

func check_gates()->void:
	preload("res://scripts/water_depth.gd").active=true
	var scenery=preload("res://scripts/scenery.gd").new()
	root.add_child(scenery)
	var world=preload("res://adventure/world_extension.gd").new()
	root.add_child(world)
	world.setup(scenery)
	var ids:Dictionary={}
	var gate_ids:Dictionary={}
	for proxy in scenery.collision_obstacles:
		var id:String=proxy.get("obstacleId","")
		if id.is_empty() or ids.has(id) or str(proxy.get("owner","")).is_empty():
			fail("Missing or duplicate obstacle identity", -1);return
		ids[id]=true
	for home in scenery.homes.values():
		for index in home.yard.proxy_ids:
			gate_ids[index]=scenery.collision_obstacles[index].obstacleId
	var packet_bytes:=(JSON.stringify({"type":"scenery","obstacles":scenery.collision_obstacles})+"\n").to_utf8_buffer().size()
	print("Village registration: ",ids.size()," proxies, ",packet_bytes," wire bytes")
	# Sweep the actual workshop leaf boxes past the facade and its projecting veranda.
	var shop=scenery.homes[5]
	var shop_gate=shop.yard
	var porch:=Rect2(Vector2(shop.front.x-shop.width*.5-.225,shop.front.z-shop.depth-.24),Vector2(shop.width+.45,shop.depth+.24+1.15))
	for step in 91:
		shop_gate.set_pose(deg_to_rad(step),shop)
		for leaf in shop_gate.leaves:
			for child in leaf.get_children():
				if not child is CollisionShape3D:continue
				var box:=child.shape as BoxShape3D
				for slice in 33:
					for side in [-1.,1.]:
						var point:Vector3=child.to_global(Vector3((slice/32.-.5)*box.size.x,0,side*box.size.z*.5))
						if porch.grow(.30).has_point(Vector2(point.x,point.z)):
							fail("Workshop gate swing intersects the porch clearance at %d degrees"%step,5);return
	if shop_gate.leaf_length*2.<3.5:
		fail("Workshop driveway width",5);return
	for pass_index in 3:
		await physics_frame
		await physics_frame
		for home in scenery.homes.values():
			var yard=home.yard
			var opened:bool=(home.slot==5) != (pass_index==1)
			var at:Vector3=yard.gate_at+Vector3(.27,.75,0)
			var ray:=PhysicsRayQueryParameters3D.create(at+Vector3.BACK*.65,at-Vector3.BACK*.65)
			var hit:Dictionary=scenery.get_world_3d().direct_space_state.intersect_ray(ray)
			if hit.is_empty()!=opened:
				fail("Native gate collision",home.slot);return
			var blocked:=false
			for index in yard.proxy_ids:
				if scenery.collision_obstacles[index].obstacleId!=gate_ids[index]:
					fail("Gate identity changed during swing",home.slot);return
				var box:Dictionary=scenery.collision_obstacles[index].box
				if at.x>=box.minX and at.x<=box.maxX and at.z>=box.minZ and at.z<=box.maxZ:blocked=true
			if blocked==opened:
				fail("Jeep gate collision",home.slot);return
			var id:="home-%d-gate"%home.slot
			var approach:Vector3=yard.gate_at+Vector3.BACK
			var found:=false
			for option in home.options(approach):
				if option.id==id and option.label.begins_with("Close" if opened else "Open"):found=true
			if not found:
				fail("Gate interaction",home.slot);return
			if pass_index<2:
				home.use_fixture(id,approach)
				if home.settings().get("yard_gate_open")==opened:
					fail("Saved gate state",home.slot);return
		if pass_index<2:await create_timer(1.05).timeout
	for home in scenery.homes.values():
		var section:Dictionary=home.yard.panels[0]
		var point:=Vector2(section.at.x,section.at.z)
		home.yard.strike_boundary(home,point,.1,3.)
		if section.fallen:
			fail("Premature collapse",home.slot);return
		home.yard.strike_boundary(home,point,1.1,10.)
		if not section.fallen or world.colliders[section.proxy].collision_layer!=0 or not scenery.collision_obstacles[section.proxy].disabled:
			fail("Fallen section collision",home.slot);return
	print("Verified panel collapse and collider removal at six compounds.")
	print("All six homestead gates passed opening, closure, persistence state and both collision checks.")
	quit()

func fail(label:String,slot:int)->void:
	printerr("%s failed at house %d"%[label,slot])
	quit(1)
