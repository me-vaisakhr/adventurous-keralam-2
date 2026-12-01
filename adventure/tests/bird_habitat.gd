extends SceneTree

class Village extends Node3D:
	var scenery = preload("res://scripts/scenery.gd").new()
	var world_extension = preload("res://adventure/world_extension.gd").new()

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var script = load("res://scripts/bird_habitat.gd")
	if not script:
		quit(1)
		return
	preload("res://scripts/water_depth.gd").active = true
	var village := Village.new()
	root.add_child(village)
	village.add_child(village.scenery)
	village.add_child(village.world_extension)
	village.world_extension.setup(village.scenery)
	village.scenery.start_landscape(false)
	var sites: Dictionary = script.sites(village)
	var errors: Array[String] = []
	var tree_shapes := {}
	var checked := {}
	for species in ["crow","parrot","myna","kingfisher","woodpecker","pigeon","kuyil"]:
		var by_pose := {}
		var points := {}
		for site in sites.get(species, []):
			points[site.at] = true
			by_pose[site.pose] = true
			if site.pose in ["trunk","branch"]:
				var mesh: Mesh = site.support.mesh
				var key := [mesh,site.local_at]
				if not checked.has(key):
					checked[key] = true
					if not tree_shapes.has(mesh):
						tree_shapes[mesh] = mesh.generate_triangle_mesh()
					var axis := Vector3.UP
					if site.pose == "trunk":
						axis = (site.support.global_basis.inverse() * Vector3(site.facing)).normalized()
					var delta := axis * .015
					var hit: Dictionary = tree_shapes[mesh].intersect_segment(site.local_at+delta,site.local_at-delta)
					if hit.is_empty(): errors.append("No bark surface beneath %s" % [site.local_at])
			if site.pose == "wire" and species == "kingfisher":
				var bank := preload("res://adventure/paddy_field.gd").field_point(Vector2(-26.55,site.at.z))
				if absf(site.at.x-bank.x) > 11.0: errors.append("Kingfisher too far from canal")
			if site.pose == "trunk" and not is_equal_approx(site.facing.length(), 1.0):
				errors.append("Trunk has no facing direction")
		if species == "kingfisher" and ("wire" not in by_pose or "branch" not in by_pose):
			errors.append("Kingfisher needs canal-side wires and natural lookouts")
		if points.size() < 3:
			errors.append(species + " has fewer than three perches")
		if species in ["myna", "pigeon"] and ("ground" not in by_pose or by_pose.size() < 2):
			errors.append(species + " needs feeding and roosting sites")
		print(species, " ", points.size(), " sites ", by_pose.keys())
	for message in errors:
		push_error(message)
	quit(int(not errors.is_empty()))
