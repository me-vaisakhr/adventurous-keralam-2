extends SceneTree

const TestWorld = preload('res://scripts/test_world.gd')
const EXTENSION_PATH = 'res://adventure/world_extension.gd'
const PLACES_PATH = 'res://adventure/assets/places.json'

class WorldHarness extends Node3D:
	var scenery: Node3D

var failures := 0
var checks := 0
var harness: WorldHarness
var scenery: Node3D

func _initialize() -> void:
	call_deferred('_run')

func check(condition: bool, message: String) -> void:
	checks += 1
	if not condition:
		failures += 1
		push_error('WORLD CONTRACT: ' + message)

func _run() -> void:
	check(FileAccess.file_exists(EXTENSION_PATH), 'adventure world extension must exist')
	if failures:
		finish()
		return
	var extension_script = load(EXTENSION_PATH)
	check(extension_script != null and extension_script.can_instantiate(), 'extension must be a valid native Godot script')
	if failures:
		finish()
		return
	harness = WorldHarness.new()
	root.add_child(harness)
	scenery = load('res://scripts/scenery.gd').new()
	harness.scenery = scenery
	harness.add_child(scenery)
	var original_count: int = scenery.collision_obstacles.size()
	var original_proxies: Array = scenery.collision_obstacles.duplicate(true)
	var extension = extension_script.new()
	harness.add_child(extension)
	check(extension.has_method('setup') and extension.has_method('build_collisions'), 'extension must expose setup and collision rebuild')
	if failures:
		finish()
		return
	extension.setup(scenery)
	await physics_frame
	await physics_frame
	check(scenery.collision_obstacles.size() > original_count + 10, 'landmarks and the border must supply physical vehicle obstacles')
	check(scenery.collision_obstacles.slice(0, original_count) == original_proxies, 'existing scenery obstacle data must remain intact')
	var colliders: Array = extension.colliders
	print('WORLD BUDGET: %d original proxies, %d added proxies, %d native obstacles' % [original_count, colliders.size() - original_count, colliders.size()])
	check(colliders.size() == scenery.collision_obstacles.size(), 'every original and added vehicle proxy must have a native obstacle collider')
	check(colliders.size() < original_count + 100, 'additive scenery must use a limited number of native colliders')
	for body in colliders:
		check(body is StaticBody3D and body.collision_layer == 1 and body.collision_mask == 0, 'native obstacles must use world layer 1 and no mask')
		var shape_node: CollisionShape3D = body.get_child(0)
		check(shape_node.shape is BoxShape3D or shape_node.shape is CylinderShape3D, 'obstacles must use simple box or cylinder shapes')
	check(extension.terrain_body is StaticBody3D, 'native terrain body must be available to integration')
	check(extension.terrain_body.collision_layer == 1 and extension.terrain_body.collision_mask == 0, 'terrain must share world layer 1')
	var terrain_exclusions: Array[RID] = []
	for body in colliders:
		terrain_exclusions.append(body.get_rid())
	var space := scenery.get_world_3d().direct_space_state
	var samples := [Vector2(0, 0), Vector2(-74, -69), Vector2(234, 134), Vector2(125, 55), Vector2(112, 48), Vector2(40, 48), Vector2(20, 6), Vector2(85, 31), Vector2(130.25, 60.25)]
	for point in samples:
		var expected: float = TestWorld.height_at(point.x, point.y)
		var query := PhysicsRayQueryParameters3D.create(Vector3(point.x, 20, point.y), Vector3(point.x, -5, point.y), 1)
		query.exclude = terrain_exclusions
		var hit := space.intersect_ray(query)
		check(not hit.is_empty(), 'native terrain must receive a ray at ' + str(point))
		if not hit.is_empty():
			check(hit.collider == extension.terrain_body, 'terrain query must hit the published terrain body')
			check(absf(hit.position.y - expected) < 0.016, 'native hill height must agree with the vehicle height function at ' + str(point))
	var outside := PhysicsRayQueryParameters3D.create(Vector3(-76, 20, 0), Vector3(-76, -5, 0), 1)
	outside.exclude = terrain_exclusions
	check(space.intersect_ray(outside).is_empty(), 'terrain collision must end at the configured map bounds')
	var gate_height: float = TestWorld.height_at(85, 43)
	var gate_low := ray(space, Vector3(83, gate_height + 0.7, 43), Vector3(87, gate_height + 0.7, 43))
	var gate_high := ray(space, Vector3(83, gate_height + 1.75, 43), Vector3(87, gate_height + 1.75, 43))
	check(gate_low.is_empty(), 'the farm gate must retain its usable lower opening')
	check(not gate_high.is_empty(), 'the original overhead gate beam must collide at its real height')
	var palm := ray(space, Vector3(-15, 0.5, -9), Vector3(-11, 0.5, -9))
	check(not palm.is_empty(), 'original palm trunks must stop native movement')
	if not palm.is_empty():
		check(palm.collider.get_child(0).shape is CylinderShape3D, 'tree proxies must become cylindrical native contacts')
	for segment in [[Vector3(-77, 0.8, 10), Vector3(-73, 0.8, 10)], [Vector3(233, 0.8, 10), Vector3(237, 0.8, 10)], [Vector3(0, 0.8, -72), Vector3(0, 0.8, -68)], [Vector3(0, 0.8, 133), Vector3(0, 0.8, 137)]]:
		check(not ray(space, segment[0], segment[1]).is_empty(), 'all four configured world edges must stop native movement')
	check(FileAccess.file_exists(PLACES_PATH), 'landmark data must be present')
	if FileAccess.file_exists(PLACES_PATH):
		var places = JSON.parse_string(FileAccess.get_file_as_string(PLACES_PATH))
		check(places is Array, 'landmark data must be an array')
		if places is Array:
			var ids := {}
			for place in places:
				check(place.has('id') and place.has('name') and place.has('position') and place.has('role'), 'every place needs display and navigation data')
				if place.has('id'):
					ids[place.id] = place
			for id in ['workshop', 'tea_depot', 'tea_shed', 'hill_track']:
				check(ids.has(id), 'required landmark must be discoverable: ' + id)
				var marker := scenery.find_child(id, true, false) as Node3D
				check(marker != null, 'landmark must exist in the native world: ' + id)
				if marker != null and ids.has(id):
					var coordinates: Array = ids[id].position
					check(marker.position.distance_to(Vector3(coordinates[0], coordinates[1], coordinates[2])) < 0.01, 'landmark nodes must be usable as navigation waypoints: ' + id)
			if ids.has('tea_depot'):
				check(Vector2(ids.tea_depot.position[0], ids.tea_depot.position[2]).distance_to(Vector2(-25, -6)) < 6, 'tea pickup must be near the existing job origin')
			if ids.has('tea_shed'):
				check(Vector2(ids.tea_shed.position[0], ids.tea_shed.position[2]).distance_to(Vector2(70, 5)) < 6, 'delivery shed must be near the existing job destination')
	# Test useful standing space and continuous road access with a human sized native capsule.
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.33
	capsule.height = 1.72
	for point in [Vector2(-25, 0), Vector2(-25, -1.2), Vector2(70, -10), Vector2(70, -8), Vector2(70, -6), Vector2(70, -4), Vector2(70, -2), Vector2(70, 0)]:
		var query := PhysicsShapeQueryParameters3D.new()
		query.shape = capsule
		query.collision_mask = 1
		query.transform.origin = Vector3(point.x, TestWorld.height_at(point.x, point.y) + 0.90, point.y)
		check(space.intersect_shape(query).is_empty(), 'job approach and standing space must stay clear at ' + str(point))
	# New scenery must also preserve the vehicle's existing centreline routes.
	var vehicle_clearance := BoxShape3D.new()
	vehicle_clearance.size = Vector3(2.15, 1.75, 2.15)
	var original_exclusions: Array[RID] = [extension.terrain_body.get_rid()]
	for i in range(original_count):
		original_exclusions.append(colliders[i].get_rid())
	for road in TestWorld.config().roads:
		for point in road.points:
			var query := PhysicsShapeQueryParameters3D.new()
			query.shape = vehicle_clearance
			query.collision_mask = 1
			query.exclude = original_exclusions
			query.transform.origin = Vector3(point[0], TestWorld.height_at(point[0], point[1]) + 1.02, point[1])
			check(space.intersect_shape(query).is_empty(), 'additive scenery must preserve driving clearance on ' + road.name + ' at ' + str(point))
	var walker := CharacterBody3D.new()
	walker.collision_layer = 0
	walker.collision_mask = 1
	var walker_shape := CollisionShape3D.new()
	walker_shape.shape = capsule
	walker.add_child(walker_shape)
	harness.add_child(walker)
	walker.position = Vector3(-5, 0.9, -2.9)
	await physics_frame
	var contact := walker.move_and_collide(Vector3(0, 0, -8))
	check(contact != null and walker.position.z > -6.6, 'a native character must stop before crossing the original workshop wall')
	walker.free()
	var count_before: int = scenery.collision_obstacles.size()
	extension.build_collisions()
	await physics_frame
	await physics_frame
	check(extension.colliders.size() == count_before, 'rebuilding native collisions must preserve one contact per obstacle')
	check(scenery.collision_obstacles.size() == count_before, 'rebuilding native contacts must not duplicate vehicle proxies')
	extension.setup(scenery)
	check(scenery.collision_obstacles.size() == count_before, 'setup must be safe when repeated by scene integration')
	if '--capture' in OS.get_cmdline_user_args():
		await capture_previews()
	finish()

func ray(space: PhysicsDirectSpaceState3D, from: Vector3, to: Vector3) -> Dictionary:
	return space.intersect_ray(PhysicsRayQueryParameters3D.create(from, to, 1))

func capture_previews() -> void:
	root.size = Vector2i(1440, 900)
	var camera := Camera3D.new()
	camera.fov = 48
	harness.add_child(camera)
	camera.current = true
	for view in [
		['depot', Vector3(-43, 15, 12), Vector3(-25, 1, -5)],
		['shed', Vector3(55, 15, -18), Vector3(73, 1, 4)],
		['village', Vector3(-39, 34, 48), Vector3(-7, 0, 5)]
	]:
		camera.position = view[1]
		camera.look_at(view[2])
		await process_frame
		await process_frame
		await RenderingServer.frame_post_draw
		var path: String = '/tmp/adventure-world-' + view[0] + '.png'
		root.get_texture().get_image().save_png(path)
		print('WORLD PREVIEW: ' + path)

func finish() -> void:
	print('WORLD CONTRACT: %d checks, %d failures' % [checks, failures])
	if is_instance_valid(harness):
		harness.free()
	quit(1 if failures else 0)
