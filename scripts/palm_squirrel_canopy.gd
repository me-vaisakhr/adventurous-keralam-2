extends RefCounted

const Habitat = preload("res://scripts/bird_habitat.gd")
var woods := {}
var nest_mesh: ArrayMesh

func wood_surface(mesh: Mesh) -> TriangleMesh:
	if woods.has(mesh): return woods[mesh]
	var source := mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = source[Mesh.ARRAY_VERTEX]
	var colors: PackedColorArray = source[Mesh.ARRAY_COLOR]
	var crop: PackedVector2Array = source[Mesh.ARRAY_TEX_UV2]
	var indices: PackedInt32Array = source[Mesh.ARRAY_INDEX]
	var faces := PackedVector3Array()
	for i in range(0,indices.size(),3):
		var k := indices[i]
		if crop[k].y>.5 or colors[k].g-colors[k].r>.008: continue
		for corner in 3: faces.append(vertices[indices[i+corner]])
	var shape := TriangleMesh.new()
	shape.create_from_faces(faces)
	woods[mesh] = shape
	return shape

# Climb on sampled bark to the fork before taking the short final bound onto
# the upper surface of a branch. Store tree-local points for landscape growth.
func routes(s: Dictionary) -> Array[Dictionary]:
	var tree: MeshInstance3D = s.tree
	var wood := wood_surface(tree.mesh)
	var candidates: Array = Habitat.WOOD[tree.get_meta("species")]
	var result: Array[Dictionary] = []
	for k in candidates.size()-3:
		var goal: Vector3 = candidates[k]
		var top := wood.intersect_segment(goal+Vector3.UP*.32,goal-Vector3.UP*.18)
		if top.is_empty(): continue
		goal = top.position
		var start: Vector3 = s.bark[-1]
		var outward := (tree.global_basis.inverse()*Vector3(s.out)).normalized()
		var bearing := Vector3(goal.x,0,goal.z).normalized()
		var turn := outward.signed_angle_to(bearing,Vector3.UP)
		var path := PackedVector3Array([start])
		var normals := PackedVector3Array([outward])
		var steps := maxi(4,ceili(absf(goal.y-start.y)*tree.scale.y/.13))
		for j in range(1,steps+1):
			var t := float(j)/steps
			var direction := outward.rotated(Vector3.UP,turn*smoothstep(0.,.75,t))
			var z := lerpf(start.y,goal.y-.18,t)
			var axis := Vector3(0,z,0)
			var hit := wood.intersect_segment(axis+direction*.65,axis-direction*.32)
			if hit.is_empty(): break
			var point: Vector3 = hit.position
			if tree.to_global(path[-1]).distance_to(tree.to_global(point))>.33: break
			path.append(point)
			normals.append(direction)
		var delta := tree.to_global(path[-1]).distance_to(tree.to_global(goal))
		if delta>1.65 or path.size()<3: continue
		var launch := path[-1]
		var normal := normals[-1]
		var leap_steps := maxi(3,ceili(delta/.12))
		var clear := true
		for j in range(1,leap_steps+1):
			var t := float(j)/leap_steps
			var lift := sin(PI*t)*(.14+.17*delta)/tree.scale.y
			var point := launch.lerp(goal,t)+(Vector3.UP+normal*.65)*lift
			var up := normal.lerp(Vector3.UP,t).normalized()
			# Check at belly height so the endpoints can touch their supports.
			if not wood.intersect_segment(path[-1]+normals[-1]*.045/tree.scale.y,point+up*.045/tree.scale.y).is_empty():
				clear = false
				break
			path.append(point)
			normals.append(up)
		if clear:
			result.append({"at":goal,"path":path,"normals":normals,"facing":bearing})
	result.sort_custom(func(a,b):return a.path.size()<b.path.size())
	return result

func nest(tree: Node3D, at: Vector3) -> MeshInstance3D:
	if not nest_mesh:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var material := StandardMaterial3D.new()
		material.vertex_color_use_as_albedo=true
		material.cull_mode=BaseMaterial3D.CULL_DISABLED
		material.roughness=1.
		st.set_material(material)
		var rng := RandomNumberGenerator.new()
		rng.seed=194
		# Crossing dry leaf strips curl around an open side entrance.
		for i in 170:
			var angle:=rng.randf_range(-PI,PI)
			var tilt:=rng.randf_range(-.9,1.)
			var stroke:=rng.randf_range(.25,.75)
			var color:=Color("#775c3d").lerp(Color("#b1905e"),rng.randf()).srgb_to_linear()
			for j in 4:
				var points := PackedVector3Array()
				for side in [-1.,1.]:
					for step in [j,j+1]:
						var a:float=angle+stroke*step*.25
						var h:float=clampf(tilt+sin(a*2.)*.18+side*.045,-.99,.99)
						var radial:=sqrt(1.-h*h)
						points.append(Vector3(cos(a)*radial*.13,.085+h*.10,sin(a)*radial*.115))
				if points[0].z<-.08 and absf(points[0].x)<.057 and points[0].y>.04 and points[0].y<.132: continue
				for index in [0,1,2,2,1,3]:
					st.set_color(color)
					st.add_vertex(points[index])
		st.generate_normals()
		nest_mesh=st.commit()
	var node:=MeshInstance3D.new()
	node.name="LeafDrey"
	node.mesh=nest_mesh
	tree.add_child(node)
	node.position=at
	node.scale=Vector3.ONE/tree.scale.y
	node.visibility_range_end=37.
	return node
