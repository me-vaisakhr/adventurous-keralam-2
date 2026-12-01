extends SceneTree

class TestBirds extends Node3D:
	var birds: Array = []

class Policy extends RefCounted:
	func is_on_foot() -> bool: return true

class Village extends Node3D:
	var scenery = preload("res://scripts/scenery.gd").new()
	var world_extension = preload("res://adventure/world_extension.gd").new()
	var walker := Node3D.new()
	var jeep := Node3D.new()
	var policy := Policy.new()
	var adventure_ready := false

func verify(check: bool, label: String) -> bool:
	if not check: push_error(label)
	return check

func _initialize() -> void: call_deferred("run")

func run() -> void:
	var village := Village.new()
	root.add_child(village)
	village.add_child(village.scenery)
	village.add_child(village.world_extension)
	village.world_extension.setup(village.scenery)
	village.scenery.start_landscape(false)
	village.add_child(village.walker)
	village.add_child(village.jeep)
	village.walker.position = Vector3.ONE*200.
	village.jeep.position = Vector3.ONE*200.
	var manager := preload("res://scripts/palm_squirrels.gd").new()
	village.add_child(manager)
	manager.setup(village)
	manager.set_physics_process(false)
	await physics_frame
	await physics_frame
	if manager.squirrels.size()!=manager.POPULATION:
		push_error("Expected five distinct viable tree habitats")
		quit(1)
		return
	var s: Dictionary = manager.squirrels[0]
	var at: Vector3 = s.actor.global_position
	var foot: Vector3 = manager.grounded(s.tree.to_global(s.foot))
	print("Squirrel at ",at," tree ",s.tree.get_meta("species")," foot ",foot)
	var ok := true
	var life=village.scenery.life
	ok = verify(s.actor.is_in_group("palm_squirrels"), "s.actor.is_in_group(\"palm_squirrels\")") and ok
	ok = verify(s.actor.get_meta("grounded",false) and s.actor.get_meta("disturbed_at",-1.)<0., "s.actor.get_meta(\"grounded\",false) and s.actor.get_meta(\"disturbed_at\",-1.)<0.") and ok
	# Leave the two real yard pets in place through habitat selection, then
	# isolate the following deterministic individual encounters.
	for pet:Node3D in get_nodes_in_group("village_animals"):
		if String(pet.name) not in ["Cat","Dog"]: continue
		pet.hide()
	var count:=0
	for a in manager.squirrels:
		if a.tree.has_meta("yard_fruit_tree"):
			count+=1
			var place:Vector3=a.tree.global_position
			var proxy:Dictionary=village.scenery.collision_obstacles[a.tree.get_meta("proxy")]
			ok = verify(absf(proxy.x-place.x)<.001 and absf(proxy.z-place.z)<.001, "absf(proxy.x-place.x)<.001 and absf(proxy.z-place.z)<.001") and ok
			ok = verify(preload("res://scripts/test_world.gd").planting_space(place.x,place.z,2.), "preload(\"res://scripts/test_world.gd\").planting_space(place.x,place.z,2.)") and ok
			ok = verify(preload("res://scripts/test_world.gd").road_clearance(place.x,place.z)>=2., "preload(\"res://scripts/test_world.gd\").road_clearance(place.x,place.z)>=2.") and ok
	ok = verify(count==2, "count==2") and ok
	for id in ["Cat","Dog","Person"]:
		var visitor := Node3D.new()
		visitor.name = id
		village.add_child(visitor)
		if id=="Person": village.walker.global_position=at
		else: visitor.add_to_group("village_animals")
		visitor.global_position = at
		manager.collect_threats()
		ok = verify(manager.is_threatened(at), "manager.is_threatened(at)") and ok
		visitor.free()
		village.walker.global_position = Vector3.ONE*200.
	village.walker.global_position = at + Vector3.RIGHT*.8
	for i in 300: manager._physics_process(1./60.)
	print("Threat response ",s.state," height ",s.actor.global_position.y-foot.y)
	ok = verify(s.state=="refuge" and s.actor.global_position.y>foot.y+1., "s.state==\"refuge\" and s.actor.global_position.y>foot.y+1.") and ok
	ok = verify(not s.actor.get_meta("grounded",true) and s.actor.get_meta("disturbed_at",-1.)>=0., "not s.actor.get_meta(\"grounded\",true) and s.actor.get_meta(\"disturbed_at\",-1.)>=0.") and ok
	ok = verify(at.distance_to(s.actor.get_meta("disturbed_position",Vector3.INF))<.2, "at.distance_to(s.actor.get_meta(\"disturbed_position\",Vector3.INF))<.2") and ok
	var reserved:Vector3=s.tree.to_global(s.branch.at)
	ok = verify(manager.reserves_perch(reserved), "manager.reserves_perch(reserved)") and ok
	village.walker.global_position = Vector3.ONE*200.
	var saw_ground := false
	for i in 800:
		manager._physics_process(1./60.)
		if s.state=="forage": saw_ground = true
	ok = verify(saw_ground, "saw_ground") and ok
	for animal in manager.squirrels:
		var ground: Vector3 = manager.grounded(animal.tree.to_global(animal.foot))
		village.walker.global_position = ground+Vector3.RIGHT*.8
		for tick in 650: manager._physics_process(1./60.)
		print("Escape route ",animal.actor.name," ",animal.state," at ",ground)
		ok = verify(animal.state=="refuge", "animal.state==\"refuge\"") and ok
	village.jeep.global_position = at
	ok = verify(not manager.route_clear(s,at+Vector3.RIGHT*.4,at), "not manager.route_clear(s,at+Vector3.RIGHT*.4,at)") and ok
	village.walker.position=Vector3.ONE*200.
	village.jeep.position=Vector3.ONE*200.
	for tick in 1000: manager._physics_process(1./60.)
	ok = verify(not manager.reserves_perch(reserved), "not manager.reserves_perch(reserved)") and ok

	# A bird already heading to the drey has priority. Check a spare limb
	# (or a wait on the trunk) and the return to the nest once it is vacant.
	var birds:=TestBirds.new()
	birds.name="WildBirds"
	village.add_child(birds)
	var bird:=Node3D.new()
	birds.add_child(bird)
	bird.position=Vector3.ONE*100.
	var drey:Vector3=s.tree.to_global(s.branches[0].at)
	birds.birds=[{"actor":bird,"goal":{"at":drey}}]
	life.days=46.+3./24.
	for tick in 850: manager._physics_process(1./60.)
	ok = verify(s.state in ["roost","trunk_wait"] and not manager.reserves_perch(drey), "s.state in [\"roost\",\"trunk_wait\"] and not manager.reserves_perch(drey)") and ok
	birds.birds.clear()
	for tick in 900: manager._physics_process(1./60.)
	print("Dusk nest ",s.state," reservation ",manager.reserves_perch(drey))
	ok = verify(s.state=="nest" and manager.reserves_perch(drey), "s.state==\"nest\" and manager.reserves_perch(drey)") and ok
	ok = verify(s.actor.global_position.distance_to(s.nest.global_position)<.04, "s.actor.global_position.distance_to(s.nest.global_position)<.04") and ok
	life.days=47.+16./24. # 08:00 on the village clock
	for tick in 1000: manager._physics_process(1./60.)
	ok = verify(s.actor.get_meta("grounded",false) and not manager.reserves_perch(drey), "s.actor.get_meta(\"grounded\",false) and not manager.reserves_perch(drey)") and ok

	var fruit_s:Dictionary=manager.squirrels[1]
	var tree:MeshInstance3D=fruit_s.tree
	life.days=46.
	ok = verify(not manager.tree_fruit_available(tree), "not manager.tree_fruit_available(tree)") and ok
	life.days=195.
	var carried:=false
	var ate_in_cover:=false
	for tick in 1500:
		manager._physics_process(1./60.)
		if fruit_s.carrying and fruit_s.mouth.visible: carried=true
		if fruit_s.state=="refuge" and fruit_s.carrying: ate_in_cover=true
	ok = verify(carried and ate_in_cover and not fruit_s.carrying and not fruit_s.food.visible, "carried and ate_in_cover and not fruit_s.carrying and not fruit_s.food.visible") and ok
	ok = verify(not manager.take_ground_fruit(tree), "not manager.take_ground_fruit(tree)") and ok
	var first:bool=manager.take_tree_fruit(tree)
	var second:bool=manager.take_tree_fruit(tree)
	var third:bool=manager.take_tree_fruit(tree)
	ok = verify(first and second and not third, "first and second and not third") and ok
	var save:="/tmp/palm-squirrel-test-%d.cfg"%Time.get_ticks_usec()
	life.store(save)
	ok=verify(FileAccess.file_exists(save),"Temporary landscape save written") and ok
	var restored=preload("res://scripts/village_life.gd").new()
	restored.restore(save)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(save))
	village.scenery.life=restored
	ok = verify(not manager.tree_fruit_available(tree) and not manager.ground_fruit_available(tree), "not manager.tree_fruit_available(tree) and not manager.ground_fruit_available(tree)") and ok
	restored.days+=2.
	ok = verify(manager.tree_fruit_available(tree) and manager.ground_fruit_available(tree), "manager.tree_fruit_available(tree) and manager.ground_fruit_available(tree)") and ok
	print("Food cycle carried=",carried," under cover=",ate_in_cover," shared harvest=", [first,second,third])
	print("PALM_SQUIRRELS population=",manager.squirrels.size()," forage=",saw_ground," checks=",ok)
	quit(0 if ok else 1)
