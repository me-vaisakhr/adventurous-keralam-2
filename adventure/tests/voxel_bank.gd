extends SceneTree
const World=preload("res://scripts/test_world.gd")
var fails:=0
func check(value:bool,detail:String)->void:
	if not value:
		push_error(detail)
		fails+=1
func _initialize()->void:call_deferred("verify")
func verify()->void:
	var game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	var limit:=Time.get_ticks_msec()+45000
	while (not game.adventure_ready or game.state.is_empty()) and Time.get_ticks_msec()<limit:await process_frame
	check(game.connected and game.adventure_ready,"Production bridge/scene not ready")
	var bank=World.Chunks.bank
	if not bank:
		check(false,"Native bank not present")
		game.finish(1)
		return
	var walker=game.walker
	var rays:=[]
	var original:float=World.Chunks.survey_height(36,364)
	var base_state:bool=bank.cuts==0
	if base_state:
		walker.position=Vector3(34,World.height_at(34,364)+.01,364)
		for i in 3:
			game.request_action("estate-drain-dig")
			check(bank.cuts==i+1,"Dig action failed")
			for frame in 3:await physics_frame
	while game.state.get("voxelRevision",-1)!=3 and Time.get_ticks_msec()<limit:await process_frame
	check(game.state.get("voxelRevision",-1)==3,"Live bridge did not acknowledge saved voxel surface")
	var low:float=bank.height_at(36,364)
	check(original-low>.29,"Passage is too shallow")
	var space=game.scenery.get_world_3d().direct_space_state
	var worst:=0.
	for iz in 11:
		for ix in 11:
			var x:=34.05+ix*.39;var z:=362.05+iz*.39
			var req:=PhysicsRayQueryParameters3D.create(Vector3(x,18,z),Vector3(x,8,z),1)
			var hit:Dictionary=space.intersect_ray(req)
			check(not hit.is_empty() and hit.collider==bank.body,"Unexpected collision owner")
			if not hit.is_empty():
				worst=maxf(worst,absf(float(hit.position.y)-World.height_at(x,z)))
				rays.append([x,z,hit.position.y])
			req.exclude=[bank.body.get_rid()]
			check(space.intersect_ray(req).is_empty(),"Duplicate terrain beneath bank")
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--voxel-rays="):
			var file:=FileAccess.open(arg.trim_prefix("--voxel-rays="),FileAccess.WRITE)
			file.store_string(JSON.stringify(rays))
	check(worst<.002,"Native and sampled top disagree")
	walker.position=Vector3(33.4,World.height_at(33.4,364)+.05,364)
	walker.velocity=Vector3.ZERO
	walker.set_physics_process(false)
	for i in 350:
		await physics_frame
		walker.set_controls(Vector2(1,0),0,false)
		walker._physics_process(1./60.)
	check(walker.position.x>38,"Walker did not traverse the excavated surface")
	var herd=game.world_extension.estate_courtyard.herd
	herd.set_physics_process(false)
	herd.auto_patrol=false
	for animal in herd.flock:
		animal.body.position=herd.point(32,380)
		animal.destination=animal.body.position
	for animal in herd.flock:
		var id:String=animal.id
		animal.body.position=herd.point(35.5,360.8)
		var target:Vector3=NavigationServer3D.map_get_closest_point(herd.maps[id],herd.point(36,364.4))
		animal.destination=herd.point(target.x,target.z)
		animal.repath=0.
		animal.rest_clock=0.
		animal.walk_velocity=Vector2.ZERO
		var steps:=0
		var contact_error:=0.
		for tick in 1000:
			herd._physics_process(1./60.)
			var pos:Vector3=animal.body.position
			if bank.owns(pos.x,pos.z):
				steps+=1
				contact_error=maxf(contact_error,absf(pos.y-bank.height_at(pos.x,pos.z)))
			if pos.distance_to(animal.destination)<.22:break
		print("ESTATE_VOXEL_ANIMAL id=",id," end=",animal.body.position," bank_steps=",steps," contact_error=",contact_error)
		check(steps>10 and animal.body.position.distance_to(animal.destination)<.26 and contact_error<.1,"Animal traversal failed: "+id)
		animal.body.position=herd.point(32,380)
		animal.destination=animal.body.position
		var route=herd.path(id,herd.point(32.4,360.5),herd.point(32.1,378))
		check(route.size()>1,"Animal route lost: "+id)
		var region:NavigationRegion3D=herd.sections[id+"_approach"]
		check(region.navigation_mesh.get_polygon_count()>0,"Recast failed")
	print("ESTATE_VOXEL restored=",not base_state," cut_count=",bank.cuts," mesh_triangles=",bank.faces.size()/3," depth_m=",original-low," native_max_error_m=",worst," walker_end=",walker.position," bridge_revision=",game.state.get("voxelRevision",-1)," failures=",fails)
	game.finish(int(fails>0))
