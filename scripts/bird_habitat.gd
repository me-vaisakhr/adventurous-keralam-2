extends RefCounted

const Field = preload("res://adventure/paddy_field.gd")
# Barycentres of exposed bark triangles on the two imported fruit-tree meshes.
# The lower three points are on the trunk. Transform them with the planted tree
# so random yaw, growth and terrain elevation all carry through to the feet.
const WOOD = {
	"mango-tree": [
		Vector3(.530421,3.549513,.037154), Vector3(-.913886,4.297185,-.699712),
		Vector3(.549417,4.148139,-.817953), Vector3(-.760687,4.219187,.733113),
		Vector3(.18902,4.688848,1.481497),
		Vector3(.2363,1.4173,.0933), Vector3(-.2276,1.6445,.1966), Vector3(-.1646,1.6749,-.1778)],
	"jackfruit-tree": [
		Vector3(.186209,6.817709,.611257), Vector3(-1.39239,7.447702,-.609312),
		Vector3(.001131,6.619029,-.62378), Vector3(1.127231,7.539527,-.614023),
		Vector3(.2105,1.4749,.1475), Vector3(-.1917,2.6676,.1898), Vector3(-.2528,2.6590,-.2281)]
}
const BARK_NORMALS = {
	"mango-tree": [Vector3(.8857,0,.4422),Vector3(-.6197,0,.7735),Vector3(-.6181,0,-.7854)],
	"jackfruit-tree": [Vector3(.9000,0,.4330),Vector3(-.6236,0,.7815),Vector3(-.6236,0,-.7817)]
}

static func sites(game) -> Dictionary:
	var result := {"crow":[],"parrot":[],"myna":[],"kingfisher":[],"woodpecker":[],"pigeon":[],"kuyil":[]}
	trees(game.scenery, result)
	roofs(game.scenery, result)
	bunds(game.world_extension.field, result)
	wires(game.world_extension.valley, result)
	return result

static func site(node: Node3D, local: Vector3, pose: String, place: String) -> Dictionary:
	return {"at": node.to_global(local), "pose": pose, "place": place,
		"support": node, "local_at": local}

static func trees(scenery, result: Dictionary) -> void:
	var mature: Array[MeshInstance3D] = []
	for tree: MeshInstance3D in scenery.vegetation_nodes:
		if tree.get_meta("species") in WOOD and not tree.has_meta("fallen") and tree.mesh.get_aabb().size.y * tree.scale.y >= 3.0:
			mature.append(tree)
	var shapes := {}
	for tree in mature:
		var species: String = tree.get_meta("species")
		var points: Array = WOOD[species]
		if not shapes.has(tree.mesh):
			shapes[tree.mesh] = tree.mesh.generate_triangle_mesh()
		# Find the approach from the closest playable road. Leaves and branches
		# share one mesh, so the trunk collider alone cannot establish visibility.
		var road_eye := nearest_lane(tree.global_position)
		var local_eye := tree.to_local(road_eye)
		for i in points.size():
			var local: Vector3 = points[i]
			var place := "Village mango trees" if species == "mango-tree" else "Village jackfruit trees"
			if i < points.size()-3:
				var chest := tree.to_local(tree.to_global(local) + Vector3.UP*.15)
				if not shapes[tree.mesh].intersect_segment(local_eye,chest).is_empty(): continue
				var branch := site(tree,local,"branch",place)
				for bird in ["parrot","kuyil"]:
					result[bird].append(branch)
				for canal in [Vector2(17.05,clampf(branch.at.z,12.5,26.5)), Vector2(-28.275,clampf(branch.at.z,6.,118.))]:
					var bank := Field.field_point(canal)
					var toward := bank - Vector2(branch.at.x,branch.at.z)
					if toward.length_squared() <= 64.:
						var lookout := branch.duplicate()
						lookout.place = "Garden canal fruit trees" if canal.x > 0 else "Supply canal fruit trees"
						lookout.facing = Vector3(toward.x,0,toward.y).normalized()
						result.kingfisher.append(lookout)
			else:
				var bark := site(tree,local,"trunk",place)
				var normal: Vector3 = BARK_NORMALS[species][i-(points.size()-3)]
				bark.facing = -(tree.global_basis * normal).normalized()
				result.woodpecker.append(bark)

static func nearest_lane(at: Vector3) -> Vector3:
	var p := Vector2(at.x,at.z)
	var nearest := Vector2.INF
	for road in preload("res://scripts/test_world.gd").config().roads:
		var points: Array = road.points
		for i in range(1,points.size()):
			var a := Vector2(points[i-1][0],points[i-1][1])
			var b := Vector2(points[i][0],points[i][1])
			if a == b: continue
			var candidate := Geometry2D.get_closest_point_to_segment(p,a,b)
			if p.distance_squared_to(candidate) < p.distance_squared_to(nearest):
				nearest = candidate
	return Vector3(nearest.x,preload("res://scripts/test_world.gd").height_at(nearest.x,nearest.y)+1.6,nearest.y)

static func roofs(scenery, result: Dictionary) -> void:
	var homes: Array = scenery.homes.values()
	homes.sort_custom(func(a,b): return a.floor_at.length_squared() < b.floor_at.length_squared())
	for home in homes:
		for panel in home.roofs:
			if not panel.has("ridge"): continue
			for fraction in [-.32, -.12, .12, .32]:
				# Align both feet with a raised longitudinal tile rib.
				var rib_count := ceili(float(panel.extent.x) / (.075 if home.kind == "hut" else .18))
				var rib_x: float = panel.extent.x * (roundf((fraction+.5)*rib_count)/rib_count-.5)
				var point: Vector3 = panel.ridge + Vector3(rib_x,0,.23)
				var hit: Dictionary = home.roof_hit(point+Vector3.UP, point-Vector3.UP, 0.)
				if hit.is_empty(): continue
				point.y = hit.y
				var ridge := site(scenery,point,"roof","Homestead tiled roofs")
				for bird in ["pigeon","crow","myna"]:
					result[bird].append(ridge)

static func bunds(field, result: Dictionary) -> void:
	# Snap onto the generated crest vertices. The banks meander around the plots.
	var targets: Array[Vector2] = []
	for x in [-3.2,-1.8,-.4,1.0,2.4,3.8,7.1,8.5,9.9,11.3]:
		targets.append(Field.field_point(Vector2(x,12.5)))
	var best := {}
	for mesh in field.get_children():
		if not mesh is MeshInstance3D or not mesh.material_override is ShaderMaterial: continue
		if mesh.material_override.shader != preload("res://adventure/bund_earth.gdshader"): continue
		var points: PackedVector3Array = mesh.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
		for p in points:
			if p.z < 10.0 or p.z > 14.5 or p.x < -5.0 or p.x > 13.0 or p.y < .08: continue
			for i in targets.size():
				var d := targets[i].distance_squared_to(Vector2(p.x,p.z))
				if d < .15 and (not best.has(i) or d < best[i].distance):
					best[i] = {"distance":d,"site":site(mesh,p,"ground","Garden paddy bund")}
	for i in targets.size():
		if not best.has(i): continue
		for bird in ["myna","pigeon","crow"]:
			result[bird].append(best[i].site)

static func wires(valley, result: Dictionary) -> void:
	# The pump feeder follows the east bank of the long irrigation canal.
	for span in valley.pole_wires:
		if span.is_empty(): continue
		for wire: MeshInstance3D in span.slice(0,2):
			if not wire.is_visible_in_tree(): continue
			var at := wire.global_position
			var bank := Field.field_point(Vector2(-26.55,at.z))
			if at.z > 15 and at.z < 111 and absf(at.x-bank.x) < 11.:
				var top := wire.to_local(at+Vector3.UP*wire.mesh.top_radius)
				var perch := site(wire,top,"wire","Supply canal feeder wires")
				perch.facing = Vector3(-1,0,0)
				result.kingfisher.append(perch)
			elif at.z < 4 and at.z > -45 and absf(at.x) < 90:
				var perch := site(wire,wire.to_local(at+Vector3.UP*wire.mesh.top_radius),"wire","Village roadside wires")
				result.crow.append(perch)
