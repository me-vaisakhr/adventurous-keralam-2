extends SceneTree
const World=preload("res://scripts/test_world.gd")
func _initialize()->void:
	World.Chunks.enabled=true
	for species in ["dog","ox"]:
		var radius:float=preload("res://scripts/homestead_livestock.gd").RADII[species]
		for part in ["approach","shoulder","yard"]:
			var mesh:=NavigationMesh.new()
			mesh.cell_size=.125
			mesh.cell_height=.05
			mesh.agent_radius=radius
			mesh.agent_height=.85 if species=="dog" else 1.7
			mesh.agent_max_climb=.3
			mesh.agent_max_slope=38
			mesh.region_min_size=0.
			var faces:=PackedVector3Array()
			match part:
				"approach":floor_faces(faces,25,39,359,366)
				"shoulder":
					floor_faces(faces,25,39,366,370)
					floor_faces(faces,30,34,370,372)
				"yard":
					floor_faces(faces,30,34,372,374)
					floor_faces(faces,24,40,374,384)
			var geometry:=NavigationMeshSourceGeometryData3D.new()
			geometry.add_faces(faces,Transform3D.IDENTITY)
			NavigationServer3D.bake_from_source_geometry_data(mesh,geometry)
			if mesh.get_polygon_count()==0 or ResourceSaver.save(mesh,"res://assets/terrain/navigation/%s-%s.res"%[species,part])!=OK:
				quit(1)
				return
			print("RECAST ",species," ",part," radius=",radius," polygons=",mesh.get_polygon_count())
	quit()
func floor_faces(faces:PackedVector3Array,x0:int,x1:int,z0:int,z1:int)->void:
	for x in range(x0,x1):
		for z in range(z0,z1):
			for p in [Vector2i(x,z),Vector2i(x+1,z),Vector2i(x,z+1),Vector2i(x+1,z),Vector2i(x+1,z+1),Vector2i(x,z+1)]:
				faces.append(Vector3(p.x,World.height_at(p.x,p.y),p.y))
