extends Node3D
## Additive village scenery and native contacts for the existing vehicle world.
## Call setup after scenery._ready(), before publishing its obstacle packet.

const TestWorld = preload('res://scripts/test_world.gd')
const PLACES_PATH = 'res://adventure/assets/places.json'

var colliders: Array[StaticBody3D] = []
var estate_courtyard
var terrain_body: StaticBody3D
var landmarks: Dictionary = {}
var valley
var places: Array = []

var _source: Node3D
var _landmark_root: Node3D
var _collision_root: Node3D
var _palette: Dictionary = {}

func setup(scenery: Node3D) -> void:
	if _source == scenery and is_instance_valid(_landmark_root):
		return
	assert(_source == null, 'A world extension belongs to one scenery instance.')
	_source = scenery
	if TestWorld.Chunks.enabled:
		for chunk in TestWorld.Chunks.all():
			var native_terrain:=preload("res://scripts/estate_terrain.gd").install(self,chunk)
			if native_terrain:
				for ground in scenery.get_children():
					if ground.get_meta("terrain_chunk_id","")==chunk.id:ground.hide()
	places = JSON.parse_string(FileAccess.get_file_as_string(PLACES_PATH))
	_landmark_root = Node3D.new()
	_landmark_root.name = 'AdventureLandmarks'
	_source.add_child(_landmark_root)
	_make_palette()
	for place in places:
		var group := Node3D.new()
		group.name = place.id
		group.position = Vector3(place.position[0], place.position[1], place.position[2])
		group.set_meta('landmark_id', place.id)
		group.set_meta('display_name', place.name)
		group.set_meta('role', place.role)
		group.set_meta('position', Vector3(place.position[0], place.position[1], place.position[2]))
		_landmark_root.add_child(group)
		landmarks[place.id] = group
	_make_depot(landmarks.tea_depot)
	_make_shed(landmarks.tea_shed)
	_make_paddy()
	valley=preload("res://adventure/hydel_valley.gd").new()
	valley.build(self)
	_make_grove()
	if TestWorld.Chunks.enabled:
		estate_courtyard=preload("res://adventure/estate_courtyard.gd").new()
		estate_courtyard.name="EstateCourtyard"
		add_child(estate_courtyard)
		estate_courtyard.setup(self)
		if TestWorld.Chunks.bank:estate_courtyard.herd.refresh_bank(TestWorld.Chunks.bank)
	_add_borders()
	build_collisions()
	_source.panel_broken.connect(func(index:int):
		if index<colliders.size():colliders[index].collision_layer=0)
	_source.trunks_changed.connect(_resize_trunks)

func _make_palette() -> void:
	for entry in [
		['lime', '#c8bda0'], ['laterite', '#915f45'], ['floor', '#7b7460'],
		['wood', '#594533'], ['dark', '#323c30'], ['tile', '#965c43'],
		['tile_under', '#674b36'], ['chest', '#92714c'], ['strap', '#4a5547'],
		['sack', '#b3a27a'], ['rice', '#758746'], ['palm', '#516d38'],
		['bark', '#776b51'], ['bund', '#7e6b46'], ['paint', '#d3c497'],
		['wire', '#4b514a'], ['water', '#667c64']
	]:
		_palette[entry[0]] = _source.material(Color(entry[1]))
	_palette.lime=_source.limewash(Color("#c8bda0"))
	_palette.tile.vertex_color_use_as_albedo = true
	_palette.rice.cull_mode = BaseMaterial3D.CULL_DISABLED
	_palette.rice.vertex_color_use_as_albedo = true
	_palette.palm.cull_mode = BaseMaterial3D.CULL_DISABLED
	_palette.water.roughness = 0.24
	_palette.water.metallic = 0.12
	_palette.wire.metallic = 0.4
	_palette.wire.roughness = 0.65

func _adopt(node: Node3D, group: Node3D) -> Node3D:
	node.reparent(group, true)
	return node

func _box(group: Node3D, size: Vector3, at: Vector3, mat: Material) -> MeshInstance3D:
	return _adopt(_source.box(size, at, mat,"landmark/"+str(group.name)), group) as MeshInstance3D

func _visual_box(group: Node3D, size: Vector3, at: Vector3, mat: Material) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	return _adopt(_source.mesh_node(mesh, mat, at), group) as MeshInstance3D

func _cylinder(group: Node3D, a: Vector3, b: Vector3, radius: float, mat: Material) -> MeshInstance3D:
	return _adopt(_source.cylinder(a, b, radius, mat,"landmark/"+str(group.name)), group) as MeshInstance3D

func _instances(group: Node3D, mesh: Mesh, mat: Material, transforms: Array[Transform3D], colors: Array[Color] = []) -> void:
	_adopt(_source.instances(mesh, mat, transforms, colors), group)

func _group(label: String) -> Node3D:
	var group := Node3D.new()
	group.name = label
	_landmark_root.add_child(group)
	return group

func _label(group: Node3D, text: String, at: Vector3, facing_back: bool = false, size: float = 0.0028) -> void:
	var label := Label3D.new()
	label.text = text
	label.font=preload("res://scripts/malayalam_sign.tres")
	label.font_size = 42
	label.pixel_size = size
	label.modulate = Color('#ded1a6')
	label.rotation.y = PI if facing_back else 0.0
	label.outline_size = 0
	group.add_child(label)
	label.position = group.to_local(_source.to_global(at))

func _surface_patch(group: Node3D, center: Vector2, size: Vector2, mat: Material, lift: float = 0.022) -> void:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var columns := maxi(1, ceili(size.x))
	var rows := maxi(1, ceili(size.y))
	for x in range(columns):
		for z in range(rows):
			for offset in [Vector2(0, 0), Vector2(1, 0), Vector2(0, 1), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
				var uv := Vector2((x + offset.x) / columns, (z + offset.y) / rows)
				var point := center + (uv - Vector2(.5,.5)) * size
				surface.set_uv(Vector2((uv.x if size.x < size.y else uv.y) * 2. - 1., 0.))
				surface.add_vertex(Vector3(point.x, TestWorld.height_at(point.x, point.y) + lift, point.y))
	surface.generate_normals()
	_adopt(_source.mesh_node(surface.commit(), mat), group)

func _make_depot(group: Node3D) -> void:
	var base := Vector3(-27.5, TestWorld.height_at(-27.5, -7.2), -7.2)
	_surface_patch(group, Vector2(-26, -3.0), Vector2(13, 2.0), _source.route_materials[1])
	_box(group, Vector3(8.3, 0.24, 7.0), base + Vector3(0, 0.12, 0), _palette.floor)
	_source.building_shell(base+Vector3(0,.24,-.15),7.2,4.8,3.18,1.,.65,_palette.lime,_palette.wood)
	_source.entry_ramp(base+Vector3(.65,.24,3.49),1.,_palette.floor)
	for x in [-3.8, -0.5, 3.5]:
		_cylinder(group, base + Vector3(x, 0.24, 3.45), base + Vector3(x, 2.95, 3.45), 0.075, _palette.wood)
	_visual_box(group, Vector3(8.1, 0.17, 0.18), base + Vector3(-0.1, 2.88, 3.45), _palette.wood)
	for x in [-2.4, 2.4]:
		_window(group, base + Vector3(x, 1.70, 2.28), false)
	_visual_box(group, Vector3(3.65, 0.56, 0.09), base + Vector3(0, 2.56, 2.35), _palette.wood)
	_label(group, 'കുറിഞ്ഞി\nതേയില സംഭരണശാല', base + Vector3(0, 2.56, 2.41), false, 0.0024)
	_tiled_roof(group, base + Vector3(0, 4.18, -0.10), 8.8, 7.8, 0.33)
	_gable_fill(group, base + Vector3(0, 4.18, -0.10), 7.2, base.y + 3.42, 0.33)
	for i in range(2):
		_visual_box(group, Vector3(2.3, 0.08, 0.42), base + Vector3(0, 0.04 + i * 0.08, 3.80 - i * 0.35), _palette.floor)
	_tea_chests(group, [Vector3(-30.5, base.y + 0.24, -4.7), Vector3(-29.6, base.y + 0.24, -4.7), Vector3(-30.5, base.y + 0.90, -4.7)], true)
	_sacks(group, [Vector3(-24.5, base.y + 0.24, -4.6), Vector3(-24.0, base.y + 0.24, -4.8), Vector3(-24.7, base.y + 0.24, -5.2)])
	_bench(group, Vector3(-34.1, TestWorld.height_at(-34.1, -4.5), -4.5), false)
	_freestanding_sign(group, Vector2(-19.7, -4.3), 'തേയില സംഭരണശാല\n← കയറ്റുമുറ്റം', false)
	_loading_marks(group, Vector2(-25, -1.4), false)

func _make_shed(group: Node3D) -> void:
	var base := Vector3(73, TestWorld.height_at(73, 6.7), 6.7)
	# This local spur joins the existing tar lane without changing its road data.
	_surface_patch(group, Vector2(70, -4.8), Vector2(4.4, 13.3), _source.route_materials[1], 0.024)
	_surface_patch(group, Vector2(71.6, 1.3), Vector2(13.2, 4.3), _source.route_materials[1], 0.025)
	_box(group, Vector3(10.0, 0.26, 7.2), base + Vector3(0, 0.13, 0.25), _palette.floor)
	_source.building_shell(base+Vector3(0,.26,.25),9.,4.8,3.3,-1.,-1.,_palette.lime,_palette.wood)
	_source.entry_ramp(base+Vector3(-1,.26,-3.33),-1.,_palette.floor)
	for x in [-4.55, 0.0, 4.55]:
		_cylinder(group, base + Vector3(x, 0.26, -3.50), base + Vector3(x, 2.98, -3.50), 0.085, _palette.wood)
	_visual_box(group, Vector3(9.6, 0.18, 0.20), base + Vector3(0, 2.87, -3.50), _palette.wood)
	_window(group, base + Vector3(2.85, 1.72, -2.22), true)
	_visual_box(group, Vector3(4.1, 0.55, 0.09), base + Vector3(0, 2.56, -2.22), _palette.wood)
	_label(group, 'തേയില തൂക്കുകേന്ദ്രം', base + Vector3(0, 2.56, -2.28), true, 0.00225)
	_tiled_roof(group, base + Vector3(0, 4.28, 0.0), 10.6, 8.0, 0.34)
	_gable_fill(group, base + Vector3(0, 4.28, 0.0), 9.0, base.y + 3.56, 0.34)
	_tea_chests(group, [Vector3(75.1, base.y + 0.26, 3.7), Vector3(76.0, base.y + 0.26, 3.7), Vector3(76.9, base.y + 0.26, 3.7), Vector3(76.0, base.y + 0.92, 3.7)], true)
	_sacks(group, [Vector3(77.0, base.y + 0.26, 5.0), Vector3(76.4, base.y + 0.26, 5.1), Vector3(77.2, base.y + 0.26, 5.7)])
	_bench(group, Vector3(80.3, TestWorld.height_at(80.3, 5), 5), true)
	_freestanding_sign(group, Vector2(65.9, -6.1), 'തേയില തൂക്കുകേന്ദ്രം →', true)
	_loading_marks(group, Vector2(70, 0), true)

func _window(group: Node3D, at: Vector3, back: bool) -> void:
	var side := -1.0 if back else 1.0
	_visual_box(group, Vector3(1.25, 1.0, 0.08), at, _palette.wood)
	_visual_box(group, Vector3(1.06, 0.82, 0.035), at + Vector3(0, 0, side * 0.055), _palette.dark)
	var transforms: Array[Transform3D] = []
	for x in [-0.35, 0.0, 0.35]:
		transforms.append(Transform3D(Basis.IDENTITY, at + Vector3(x, 0, side * 0.08)))
	var bar := BoxMesh.new()
	bar.size = Vector3(0.045, 0.9, 0.045)
	_instances(group, bar, _palette.lime, transforms)
	_visual_box(group, Vector3(1.34, 0.09, 0.23), at + Vector3(0, -0.55, side * 0.065), _palette.wood)

func _tiled_roof(group: Node3D, ridge: Vector3, width: float, depth: float, pitch: float) -> void:
	_source.rain_shelter(ridge-Vector3.UP*depth*.5*pitch,Vector2(width,depth))
	var under := SurfaceTool.new()
	under.begin(Mesh.PRIMITIVE_TRIANGLES)
	for side in [-1, 1]:
		var a := ridge + Vector3(-width * 0.5, 0, 0)
		var b := ridge + Vector3(width * 0.5, 0, 0)
		var c := ridge + Vector3(-width * 0.5, -depth * 0.5 * pitch, side * depth * 0.5)
		var d := ridge + Vector3(width * 0.5, -depth * 0.5 * pitch, side * depth * 0.5)
		for vertex in [a, c, b, b, c, d]:
			under.add_vertex(vertex)
	under.generate_normals()
	var under_mat: Material = _palette.tile_under
	under_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_adopt(_source.mesh_node(under.commit(), under_mat), group)
	var tile := SurfaceTool.new()
	tile.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in range(8):
		var a := Vector3(cos(i * PI / 8) * 0.11, sin(i * PI / 8) * 0.035, 0)
		var b := Vector3(cos((i + 1) * PI / 8) * 0.11, sin((i + 1) * PI / 8) * 0.035, 0)
		for vertex in [a, b, a + Vector3(0, 0, 0.34), b, b + Vector3(0, 0, 0.34), a + Vector3(0, 0, 0.34)]:
			tile.add_vertex(vertex)
	tile.generate_normals()
	var transforms: Array[Transform3D] = []
	var colors: Array[Color] = []
	for side in [-1, 1]:
		var across := Vector3(side, 0, 0)
		var down := Vector3(0, -pitch, side).normalized()
		var basis := Basis(across, down.cross(across).normalized(), down)
		for row in range(ceili(depth * 0.5 / 0.27)):
			for column in range(ceili(width / 0.215)):
				var position := ridge + Vector3(-width * 0.5 + 0.1 + column * 0.215, 0.035 - row * 0.27 * pitch, side * row * 0.27)
				transforms.append(Transform3D(basis, position))
				var variation := 0.9 + 0.12 * sin(column * 7.7 + row * 3.4)
				colors.append(Color(variation, variation, variation))
	_instances(group, tile.commit(), _palette.tile, transforms, colors)
	var ridge_tiles: Array[Transform3D] = []
	for i in range(ceili(width / 0.30)):
		ridge_tiles.append(Transform3D(Basis.from_euler(Vector3(0, PI / 2, 0)), ridge + Vector3(-width * 0.5 + i * 0.30, 0.055, 0)))
	_instances(group, tile.commit(), _palette.tile, ridge_tiles)

func _gable_fill(group: Node3D, ridge: Vector3, width: float, wall_top: float, pitch: float) -> void:
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var half_span := (ridge.y - wall_top) / pitch
	for side in [-1, 1]:
		for point in [Vector3(side * width * 0.5, wall_top - ridge.y, -half_span), Vector3(side * width * 0.5, wall_top - ridge.y, half_span), Vector3(side * width * 0.5, 0, 0)]:
			surface.add_vertex(ridge + point)
		_visual_box(group, Vector3(0.045, 0.22, 0.55), ridge + Vector3(side * (width * 0.5 + 0.025), -0.47, 0), _palette.dark)
	surface.generate_normals()
	var mat: StandardMaterial3D = _source.material(Color('#c8bda0'))
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_adopt(_source.mesh_node(surface.commit(), mat), group)

func _tea_chests(group: Node3D, positions: Array, physical: bool) -> void:
	var bodies: Array[Transform3D] = []
	var straps: Array[Transform3D] = []
	var planks: Array[Transform3D] = []
	var minimum := Vector3(INF, INF, INF)
	var maximum := Vector3(-INF, -INF, -INF)
	for position in positions:
		var p: Vector3 = position + Vector3(0, 0.325, 0)
		bodies.append(Transform3D(Basis.IDENTITY, p))
		minimum = minimum.min(p - Vector3(0.4, 0.325, 0.31))
		maximum = maximum.max(p + Vector3(0.4, 0.325, 0.31))
		for x in [-0.30, 0.30]:
			straps.append(Transform3D(Basis.IDENTITY, p + Vector3(x, 0, 0)))
		for y in [-0.22, -0.07, 0.08, 0.23]:
			for z in [-0.315, 0.315]:
				planks.append(Transform3D(Basis.IDENTITY, p + Vector3(0, y, z)))
	var chest := BoxMesh.new()
	chest.size = Vector3(0.8, 0.65, 0.6)
	_instances(group, chest, _palette.chest, bodies)
	var strap := BoxMesh.new()
	strap.size = Vector3(0.045, 0.67, 0.63)
	_instances(group, strap, _palette.strap, straps)
	var plank := BoxMesh.new()
	plank.size = Vector3(0.80, 0.022, 0.018)
	_instances(group, plank, _palette.wood, planks)
	if physical:
		_wall_proxy(minimum, maximum,"landmark/"+str(group.name))

func _sacks(group: Node3D, positions: Array) -> void:
	var mesh := SphereMesh.new()
	mesh.radius = 0.5
	mesh.height = 1.0
	mesh.radial_segments = 12
	mesh.rings = 6
	var transforms: Array[Transform3D] = []
	for position in positions:
		transforms.append(Transform3D(Basis.from_euler(Vector3(0.08, 0.3, -0.08)).scaled(Vector3(0.66, 0.84, 0.58)), position + Vector3(0, 0.42, 0)))
	_instances(group, mesh, _palette.sack, transforms)

func _bench(group: Node3D, at: Vector3, back: bool) -> void:
	_box(group, Vector3(1.9, 0.11, 0.56), at + Vector3(0, 0.49, 0), _palette.wood)
	_visual_box(group, Vector3(1.9, 0.40, 0.08), at + Vector3(0, 0.86, 0.27 if back else -0.27), _palette.wood)
	for x in [-0.70, 0.70]:
		_visual_box(group, Vector3(0.12, 0.45, 0.48), at + Vector3(x, 0.225, 0), _palette.laterite)

func _freestanding_sign(group: Node3D, at: Vector2, text: String, back: bool) -> void:
	var base := Vector3(at.x, TestWorld.height_at(at.x, at.y), at.y)
	_cylinder(group, base, base + Vector3.UP * 1.95, 0.055, _palette.wood)
	_box(group, Vector3(1.8, 0.65, 0.08), base + Vector3.UP * 1.65, _palette.wood)
	_label(group, text, base + Vector3(0, 1.65, -0.047 if back else 0.047), back, 0.00165)

func _loading_marks(group: Node3D, at: Vector2, back: bool) -> void:
	var y := TestWorld.height_at(at.x, at.y) + 0.032
	for x in [-1.2, 1.2]:
		_visual_box(group, Vector3(0.09, 0.012, 1.55), Vector3(at.x + x, y, at.y), _palette.paint)
	_visual_box(group, Vector3(2.4, 0.012, 0.09), Vector3(at.x, y, at.y + (0.75 if back else -0.75)), _palette.paint)

var field=preload("res://adventure/paddy_field.gd").new()

func _make_paddy() -> void:
	var group := _group('PaddyAndIrrigation')
	group.add_child(field)
	field.configure(_source)

func _make_grove() -> void:
	var group := _group('CoconutGrove')
	for i in range(6):
		var point := Vector2(-46 + (i % 3) * 5.2, -17 + (i / 3) * 6.0)
		var base := Vector3(point.x, TestWorld.height_at(point.x, point.y), point.y)
		_adopt(_source.make_palm(base,8.4+sin(i*2.4)*1.4),group)
	_bench(group, Vector3(-38.5, TestWorld.height_at(-38.5, -5.5), -5.5), false)

func _wall_proxy(minimum: Vector3, maximum: Vector3, producer:String="world/border") -> void:
	_source.register_proxy({'kind': 'wall', 'box': {'minX': minimum.x, 'maxX': maximum.x, 'minZ': minimum.z, 'maxZ': maximum.z}, 'minY': minimum.y, 'maxY': maximum.y},producer)

func _add_borders() -> void:
	var bounds: Array = TestWorld.travel_bounds()
	var xmin := float(bounds[0])
	var xmax := float(bounds[1])
	var zmin := float(bounds[2])
	var zmax := float(bounds[3])
	var top:=100.0 if TestWorld.Chunks.enabled else 4.0
	# Inner faces coincide with the simulator's test area; all mass is outside it.
	_wall_proxy(Vector3(xmin - 0.5, -1, zmin - 0.5), Vector3(xmin, top, zmax + 0.5))
	_wall_proxy(Vector3(xmax, -1, zmin - 0.5), Vector3(xmax + 0.5, top, zmax + 0.5))
	_wall_proxy(Vector3(xmin, -1, zmin - 0.5), Vector3(xmax, top, zmin))
	_wall_proxy(Vector3(xmin, -1, zmax), Vector3(xmax, top, zmax + 0.5))

func build_collisions() -> void:
	assert(is_instance_valid(_source), 'Call setup(scenery) before building contacts.')
	if is_instance_valid(_collision_root):
		_collision_root.free()
	colliders.clear()
	terrain_body = null
	_collision_root = Node3D.new()
	_collision_root.name = 'AdventureNativeWorld'
	_source.add_child(_collision_root)
	for index in range(_source.collision_obstacles.size()):
		var proxy: Dictionary = _source.collision_obstacles[index]
		var body := StaticBody3D.new()
		body.name = 'Obstacle_%04d' % index
		body.collision_layer = 0 if proxy.get("native_gate_leaf",false) or proxy.get("disabled",false) else 1
		body.collision_mask = 0
		body.set_meta('obstacle_index', index)
		body.set_meta('kind', proxy.kind)
		var contact := CollisionShape3D.new()
		var min_y := float(proxy.get('minY', -0.25))
		var max_y := float(proxy.get('maxY', 3.0))
		# Keep the actual vertical range, especially overhead beams. The minimum
		# thickness only protects against degenerate proxies below the terrain.
		var height := maxf(0.01, max_y - min_y)
		if proxy.kind == 'wall':
			var rect: Dictionary = proxy.box
			var shape := BoxShape3D.new()
			shape.size = Vector3(maxf(0.01, float(rect.maxX) - float(rect.minX)), height, maxf(0.01, float(rect.maxZ) - float(rect.minZ)))
			contact.shape = shape
			body.position = Vector3((float(rect.minX) + float(rect.maxX)) * 0.5, (min_y + max_y) * 0.5, (float(rect.minZ) + float(rect.maxZ)) * 0.5)
		else:
			var shape := CylinderShape3D.new()
			shape.radius = maxf(0.01, float(proxy.get('radius', 0.10)))
			shape.height = height
			contact.shape = shape
			body.position = Vector3(float(proxy.x), (min_y + max_y) * 0.5, float(proxy.z))
		body.add_child(contact)
		_collision_root.add_child(body)
		colliders.append(body)
	_build_terrain()

func _resize_trunks(indices:Array[int]) -> void:
	for index in indices:
		var proxy:Dictionary=_source.collision_obstacles[index]
		var body:=colliders[index]
		var cylinder:CylinderShape3D=body.get_child(0).shape
		cylinder.radius=maxf(.01,proxy.radius)
		cylinder.height=maxf(.01,proxy.maxY-proxy.minY)
		body.position.y=(proxy.maxY+proxy.minY)*.5

func _build_terrain() -> void:
	var bounds: Array = TestWorld.travel_bounds()
	var xmin := int(bounds[0])
	var xmax := int(bounds[1])
	var zmin := int(bounds[2])
	var zmax := int(bounds[3])
	var width := xmax - xmin + 1
	var depth := zmax - zmin + 1
	var heights := PackedFloat32Array()
	heights.resize(width * depth)
	for z in range(depth):
		for x in range(width):
			heights[z * width + x] = TestWorld.height_at(xmin + x, zmin + z)
	terrain_body = StaticBody3D.new()
	terrain_body.name = 'Terrain'
	terrain_body.collision_layer = 1
	terrain_body.collision_mask = 0
	terrain_body.position = Vector3((xmin + xmax) * 0.5, 0, (zmin + zmax) * 0.5)
	_collision_root.add_child(terrain_body)
	if not preload("res://scripts/water_depth.gd").active:
		_add_height_tile(xmin,zmin,width,depth,1.,heights)
		return
	# Replace the field region instead of overlapping two contact surfaces.
	var parts:Array=[[xmin,zmin,xmax,2],[xmin,2,-71,120],[21,2,xmax,120]]
	if TestWorld.Chunks.bank:
		parts.append_array([[xmin,120,xmax,362],[xmin,366,xmax,zmax],[xmin,362,34,366],[38,362,xmax,366]])
		TestWorld.Chunks.bank.attach(_collision_root)
	else:parts.append([xmin,120,xmax,zmax])
	for bounds_part in parts:
		var x0:int=bounds_part[0];var z0:int=bounds_part[1]
		var w:int=bounds_part[2]-x0+1;var h:int=bounds_part[3]-z0+1
		var part:=PackedFloat32Array()
		for z in h:
			var start:=(z0+z-zmin)*width+x0-xmin
			part.append_array(heights.slice(start,start+w))
		_add_height_tile(x0,z0,w,h,1.,part)
	_add_bund_patch(-71,2,92,118,heights,width,xmin,zmin)

func _add_height_tile(x0:int,z0:int,w:int,h:int,spacing:float,samples:PackedFloat32Array)->void:
	var shape:=HeightMapShape3D.new()
	shape.map_width=w;shape.map_depth=h;shape.map_data=samples
	var node:=CollisionShape3D.new()
	node.shape=shape
	node.scale=Vector3.ONE*spacing
	terrain_body.add_child(node)
	node.global_position=Vector3(x0+(w-1)*spacing*.5,0,z0+(h-1)*spacing*.5)

func _add_bund_patch(x0:int,z0:int,w:int,h:int,coarse:PackedFloat32Array,stride:int,xmin:int,zmin:int)->void:
	var water=preload("res://scripts/water_depth.gd")
	var samples:=PackedFloat32Array()
	var nx:=w*4+1;var nz:=h*4+1
	samples.resize(nx*nz)
	for iz in nz:
		for ix in nx:
			var x:=x0+ix*.25;var z:=z0+iz*.25
			var fx:=x-floorf(x);var fz:=z-floorf(z)
			var i:=(floori(z)-zmin)*stride+floori(x)-xmin
			var y:=coarse[i]*(1.-fx-fz)+coarse[i+1]*fx+coarse[i+stride]*fz if fx+fz<=1. else coarse[i+stride+1]*(fx+fz-1.)+coarse[i+1]*(1.-fz)+coarse[i+stride]*(1.-fx)
			var rise:float=water.bund(x,z)
			if rise>.004:
				y=maxf(y,TestWorld.height_at(x,z)+rise)
			samples[iz*nx+ix]=y*4.
	# Blend loose earth into the wet toe at a walkable grade.
	for sweep in 4:
		for iz in range(1,nz-1):
			for ix in range(1,nx-1):
				var i:=iz*nx+ix
				var high:=maxf(maxf(samples[i-1],samples[i+1]),maxf(samples[i-nx],samples[i+nx]))
				samples[i]=maxf(samples[i],high-.53)
	_add_height_tile(x0,z0,nx,nz,.25,samples)
