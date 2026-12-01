extends SceneTree

const World = preload("res://scripts/test_world.gd")
const Water = preload("res://scripts/water_depth.gd")
class SurfaceHost extends Node3D:
	var route_materials:Array[ShaderMaterial]=[]
	var road_material:=StandardMaterial3D.new()
	func mesh_node(mesh:Mesh, mat:Material)->MeshInstance3D:
		var child:=MeshInstance3D.new()
		child.mesh=mesh
		child.material_override=mat
		add_child(child)
		return child

func _initialize()->void:
	call_deferred("probe")

func probe()->void:
	Water.active=true
	var paths:=OS.get_cmdline_user_args()
	World.Chunks.enabled="--baseline" not in paths
	var probes:Array=JSON.parse_string(FileAccess.get_file_as_string(paths[0]))
	var host:=SurfaceHost.new()
	root.add_child(host)
	World.build_ground_surfaces(host)
	# Cast against the actual draw triangles on separate layers for earth and lanes.
	for child in host.get_children():
		var body:=StaticBody3D.new()
		body.collision_layer=4 if child.name=="VillageGround" or child.name=="NorthernGround" else 8
		var collider:=CollisionShape3D.new()
		collider.shape=child.mesh.create_trimesh_shape()
		body.add_child(collider)
		host.add_child(body)
	var extension=load("res://adventure/world_extension.gd").new()
	root.add_child(extension)
	extension._collision_root=Node3D.new()
	extension.add_child(extension._collision_root)
	extension._build_terrain()
	await physics_frame
	await physics_frame
	var space:=host.get_world_3d().direct_space_state
	for row in probes:
		var top:=Vector3(row.x,100,row.z)
		for pair in [["physics",1],["earth",4],["road",8]]:
			var query:=PhysicsRayQueryParameters3D.create(top,top-Vector3.UP*150.,pair[1])
			query.hit_back_faces=true
			var hit:=space.intersect_ray(query)
			row[pair[0]]=hit.position.y if not hit.is_empty() else null
	var file:=FileAccess.open(paths[1],FileAccess.WRITE)
	file.store_string(JSON.stringify(probes))
	file.close()
	quit()
