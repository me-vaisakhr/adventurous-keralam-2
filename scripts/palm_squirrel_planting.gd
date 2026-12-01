extends RefCounted
const World = preload("res://scripts/test_world.gd")
const Steering = preload("res://scripts/livestock_steering.gd")
const Water = preload("res://scripts/water_depth.gd")

# Leave the paths to the house, livestock shelter, gate swing and road open
# even at the trees' full grown size. Use the same placement pipeline as the grove.
static func plant(scenery) -> void:
	for slot in [0,1]:
		if not scenery.homes.has(slot): continue
		var yard:Node3D=scenery.homes[slot].get_node_or_null("HomesteadLivestock")
		if not yard: continue
		for pet in yard.flock:
			if pet.id!=("cat" if slot==1 else "dog"): continue
			var origin:=yard.to_global(pet.start)
			var direction:=Vector3(cos(3.*PI/16.),0.,-sin(3.*PI/16.)) if slot==0 else Vector3.BACK
			var at:=origin+direction*4.8
			if not safe_site(scenery,origin,at):
				at=origin+direction.rotated(Vector3.UP,-PI/16.)*5.6
				if not safe_site(scenery,origin,at): continue
			at.y=scenery.height_at(at.x,at.z)
			var tree:MeshInstance3D=scenery.plant("mango-tree",at,5.6,.20)
			tree.set_meta("yard_fruit_tree",slot)
			# Established shade trees, visible and fruiting in the initial landscape.
			scenery.woody_plants[-1].initial_years=24.+slot
			break

static func safe_site(scenery,origin:Vector3,at:Vector3) -> bool:
	if not World.planting_space(at.x,at.z,2.) or World.road_clearance(at.x,at.z)<2. or Water.at(at.x,at.z)>.005: return false
	var site:=Vector2(at.x,at.z)
	var start:=Vector2(origin.x,origin.z)
	for obstacle in scenery.collision_obstacles:
		if obstacle.get("disabled",false): continue
		var gap:=Steering.obstacle_distance(site,obstacle)
		if gap<1.45: return false
		if gap>6. or obstacle.get("maxY",INF)<origin.y+.12 or obstacle.get("minY",-INF)>origin.y+.35: continue
		for i in range(1,32):
			if Steering.obstacle_distance(start.lerp(site,i/32.),obstacle)<.09: return false
	return true
