extends SceneTree

class Farm extends "res://scripts/scenery.gd":
	func _ready() -> void: pass
	func _process(_delta: float) -> void: pass

var failures := 0

func check(ok: bool, message: String) -> void:
	if not ok:
		push_error(message)
		failures += 1

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var farm := Farm.new()
	farm.life.livestock_seed = 5279
	root.add_child(farm)
	var species := {}
	var temperaments := {}
	for slot in [0,1,2,4]:
		farm.rain_intensity = 0.
		farm.make_home(slot,Vector3(slot*25.,0,0))
		var yard = farm.homes[slot].get_node("HomesteadLivestock")
		if slot in [0,4]:
			var hens: Array = yard.flock.filter(func(m): return yard.poultry(m.id))
			check(hens.size() >= 2 and hens.size() <= 3,"Occupied coop")
		elif slot == 1:
			check(yard.flock.size() == 3 and yard.flock.back().id == "cat","Cat near the cattle yard wall")
		else:
			check(yard.flock.size() == 2,"Occupied ox shed and yard dog")
		for member in yard.flock:
			species[member.id] = true
			if member.id=="dog": temperaments[member.temperament] = true
			check(member.body.is_in_group("village_animals") and is_equal_approx(float(member.body.get_meta("contact_radius")),float(member.radius)),"Physical contact registration")
			var meshes: Array = member.model.find_children("*_body_*","MeshInstance3D",true,false)
			var body_mesh: MeshInstance3D = meshes[0] if not meshes.is_empty() else null
			var coat:ShaderMaterial = body_mesh.get_surface_override_material(0) if body_mesh else null
			check(coat != null and coat.get_shader_parameter("coat_palette") == yard.COATS[member.coat],"Visible individual coat")
			var player: AnimationPlayer = member.player
			player.play("walk")
			player.advance(.33)
			check(player.get_animation("walk").get_track_count()>6,"Articulated gait")
			for part in member.body.find_children("*","MeshInstance3D",true,false):
				var mesh: Mesh = part.mesh
				if mesh is ArrayMesh and mesh.surface_get_format(0) & Mesh.ARRAY_FORMAT_COLOR:
					check(mesh.surface_get_material(0).vertex_color_use_as_albedo,"Reference coat and plumage")
			# Applying rotation after nonuniform scale sheared the neck into a long spike.
			if member.id in ["cow","ox","calf"]:
				var neck: Node3D = member.body.find_child("Cow_neck_*_local_scale",true,false)
				check(is_instance_valid(neck),"Bovine neck animation transform")
				if neck:
					var frame: Basis = neck.global_basis
					check(absf(frame.x.normalized().dot(frame.y.normalized())) < .001,"Unskewed moving neck")
				var hide: MeshInstance3D = member.body.find_child("Bovine_body_hide",true,false)
				check(hide != null and hide.skin != null and hide.skin.get_bind_count() > 4,"Continuous skinned cattle hide")
		farm.rain_intensity = .95
		for i in 850:
			yard._physics_process(.025)
		for member in yard.flock:
			check(member.player.current_animation == member.rest and yard.flat(member.body.position-member.bed).length() < .08,"Reached shelter: %d %s" % [slot, member.id])
		farm.rain_intensity = 0.
		for i in 780:
			yard._physics_process(.025)
		for member in yard.flock:
			check(yard.flat(member.body.position-member.bed).length() > .10,"Left shelter: %d %s" % [slot, member.id])
	farm.make_home(5,Vector3(-5,0,-8.5))
	var verge = farm.homes[5].get_node("HomesteadLivestock")
	var seen := {}
	for member in verge.flock:
		seen[member.id] = true
		check(member.body.is_visible_in_tree(),"Visible by the workshop: " + member.id)
		check(member.player.get_animation("walk").get_track_count() > 6,"Articulated roadside gait: " + member.id)
		var start: Vector3 = member.body.global_position
		check(Vector2(start.x,start.z).length() < 17.0,"Within the first stretch of road")
		check(preload("res://scripts/test_world.gd").road_clearance(start.x,start.z) >= member.radius,"Clear of the driving lane at spawn: "+member.id)
	check(verge.flock.size() in [1,2] and seen.size()==verge.flock.size(),"One or two distinct roadside animals")
	for id in ["cat","dog","cow","calf","ox","hen_buff","hen_red","rooster"]:
		check(species.has(id),"Village species: "+id)
	for temperament in ["calm","territorial","friendly"]:
		check(temperaments.has(temperament),"Village dog: "+temperament)
	for tick in 900:
		verge._physics_process(.025)
		if tick % 10 != 0:
			continue
		for member in verge.flock:
			var pos: Vector3 = member.body.global_position
			check(preload("res://scripts/test_world.gd").road_clearance(pos.x,pos.z) >= member.radius-.001,"Stayed clear of the lane: "+member.id)
			var delta: Vector3 = member.body.position - member.start
			check(absf(delta.x) <= 6.1 and absf(delta.z) <= 2.9,"Stayed on assigned verge: "+member.id)
	var snapshot := func(yard):
		var animals := []
		for m in yard.flock:
			animals.append([m.id,m.temperament,m.coat])
		return animals
	var original: Array = snapshot.call(farm.homes[0].get_node("HomesteadLivestock"))
	var coats_changed := false
	var roster_changed := false
	var different_verge := false
	for seed_value in [5279,7352,184]:
		var other := Farm.new()
		other.life.livestock_seed = seed_value
		root.add_child(other)
		other.make_home(0,Vector3.ZERO)
		other.make_home(5,Vector3(-5,0,-8.5))
		var roadside_roster: Array=other.homes[5].get_node("HomesteadLivestock").flock.map(func(m): return m.id)
		check(roadside_roster.size() in [1,2],"Workshop count for seed %s"%seed_value)
		if seed_value==5279:
			check(roadside_roster==seen.keys(),"Saved workshop roster replays")
		else:
			different_verge = different_verge or roadside_roster!=seen.keys()
		var roster: Array = snapshot.call(other.homes[0].get_node("HomesteadLivestock"))
		if seed_value == 5279:
			check(original == roster,"Same landscape reproduces animals and coats")
		else:
			var originals := original.map(func(m):return m[2])
			var new_coats := roster.map(func(m):return m[2])
			coats_changed = coats_changed or originals[0] != new_coats[0]
			roster_changed = roster_changed or original.map(func(m):return m[0]) != roster.map(func(m):return m[0])
		other.free()
	check(coats_changed,"New landscapes vary coat colours")
	check(roster_changed,"New landscapes vary household rosters")
	check(different_verge,"Workshop species vary across seeds")
	print("LIVESTOCK_FAILURES ",failures)
	quit(1 if failures else 0)
