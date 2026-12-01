extends SceneTree
## Bake the visible parked blue jeep using the imported meshoptimizer index streams.
const FAR_PATH:="res://assets/estate_lod/jeep_exterior.res"
const GROUPS:=["body","front_left_wheel","front_right_wheel","rear_left_wheel","rear_right_wheel"]
var summary:Dictionary={}
var api:Dictionary={}
var game
var near_parts:Array=[]
var material_opaque:=StandardMaterial3D.new()
var material_glass:=StandardMaterial3D.new()

func _initialize()->void:call_deferred("run")

func imported_audit(path:String)->Dictionary:
	var model=load(path).instantiate()
	var nodes:Array=model.find_children("*","MeshInstance3D",true,false)
	var result:Dictionary={"mesh_instances":nodes.size(),"primitives":0,"base_triangles":0,"lowest_lod_triangles":0,"lod_primitives":0,"skinned_instances":0}
	for instance in nodes:
		if instance.skin:result.skinned_instances+=1
		for surface in instance.mesh.get("_surfaces"):
			result.primitives+=1
			result.base_triangles+=int(surface.get("index_count",surface.vertex_count))/3
			var levels:Array=surface.get("lods",[])
			if levels.size()>0:
				result.lod_primitives+=1
				result.lowest_lod_triangles+=levels[-1].size()/(6 if surface.vertex_count<=65536 else 12)
			else:result.lowest_lod_triangles+=int(surface.get("index_count",surface.vertex_count))/3
	model.free()
	return result

func run()->void:
	if not "--test-session" in OS.get_cmdline_user_args():quit(2);return
	for model in ["monsoon-jeep","livestock/dog","village/mango-tree"]:
		summary[model]=imported_audit("res://assets/"+model+".glb")
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	var deadline:=Time.get_ticks_msec()+70000
	while not game.adventure_ready or not game.state.doorsFitted or game.state.jeep.top!="curtains-up":
		if Time.get_ticks_msec()>deadline:game.finish(1);return
		await process_frame
	await process_frame
	game.part_highlight.clear()
	var jeep=game.jeep
	for m in [material_opaque,material_glass]:
		m.vertex_color_use_as_albedo=true
		m.vertex_color_is_srgb=true
		m.cull_mode=BaseMaterial3D.CULL_DISABLED
		m.roughness=.72
	material_glass.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	material_glass.albedo_color=Color(1,1,1,.24)
	var groups:Dictionary={}
	for part in GROUPS:groups[part]={}
	var root_node:Node3D=jeep.get_child(0)
	var base_nodes:=root_node.find_children("*","MeshInstance3D",true,false)
	base_nodes.append_array(jeep.gear_visual.find_children("*","MeshInstance3D",true,false))
	var original_count:=0
	var total_triangles:=0
	for instance:MeshInstance3D in base_nodes:
		if not instance.mesh or not instance.is_visible_in_tree() or (instance.layers&1)==0:continue
		if not instance.mesh is ArrayMesh:continue
		near_parts.append(instance)
		var anchor:Node3D=jeep.nodes.body
		var owner_node:Node=instance
		while owner_node!=jeep and owner_node!=null:
			if String(owner_node.name) in GROUPS:anchor=owner_node;break
			owner_node=owner_node.get_parent()
		var relative:Transform3D=anchor.global_transform.affine_inverse()*instance.global_transform
		var raw:Array=instance.mesh.get("_surfaces")
		for idx in instance.mesh.get_surface_count():
			original_count+=1
			var mat:=instance.get_active_material(idx)
			var tint:=Color.WHITE
			var glass:=false
			if mat is StandardMaterial3D:
				tint=mat.albedo_color
				glass=mat.transparency==BaseMaterial3D.TRANSPARENCY_ALPHA and tint.a<.7
			elif mat is ShaderMaterial:
				var shader_name:String=mat.shader.resource_path if mat.shader else ""
				if "rain_glass" in shader_name:glass=true;tint=Color(.6,.72,.72)
				elif "canvas" in shader_name:tint=Color("#585950")
			var arrays:=instance.mesh.surface_get_arrays(idx)
			var verts:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
			if verts.size()==0:continue
			var levels:Array=raw[idx].get("lods",[])
			var indices:PackedInt32Array
			if levels.is_empty():indices=arrays[Mesh.ARRAY_INDEX] if arrays[Mesh.ARRAY_INDEX]!=null else PackedInt32Array()
			else:
				var wheel_detail:=String(anchor.name)!="body" and String(instance.name).ends_with("__Rubber") and levels.size()>=4
				var packed:PackedByteArray=levels[-3 if wheel_detail else -1]
				var stride:=2 if verts.size()<=65536 else 4
				indices.resize(packed.size()/stride)
				for j in indices.size():indices[j]=packed.decode_u16(j*2) if stride==2 else packed.decode_u32(j*4)
			if indices.is_empty():
				indices.resize(verts.size())
				for j in indices.size():indices[j]=j
			var group:Dictionary=groups[String(anchor.name)]
			if not group.has(glass):
				var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
				st.set_material(material_glass if glass else material_opaque)
				group[glass]=st
			var builder:SurfaceTool=group[glass]
			var normals:PackedVector3Array=arrays[Mesh.ARRAY_NORMAL] if arrays[Mesh.ARRAY_NORMAL]!=null else PackedVector3Array()
			var rotation:=relative.basis.inverse().transposed()
			for v in indices:
				builder.set_color(tint)
				builder.set_normal((rotation*normals[v]).normalized() if normals.size()>v else Vector3.UP)
				builder.add_vertex(relative*verts[v])
			total_triangles+=indices.size()/3
	var group_root:=Node3D.new()
	group_root.name="DistantJeep"
	var submissions:=0
	for group_name in GROUPS:
		var instance:=MeshInstance3D.new()
		instance.name=group_name
		var merged:=ArrayMesh.new()
		for builder:SurfaceTool in groups[group_name].values():
			builder.index();builder.commit(merged);submissions+=1
		if merged.get_surface_count()==0:instance.free();continue
		instance.mesh=merged
		group_root.add_child(instance)
		instance.owner=group_root
	var scene:=PackedScene.new()
	scene.pack(group_root)
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://assets/estate_lod"))
	var saved:=ResourceSaver.save(scene,FAR_PATH,ResourceSaver.FLAG_COMPRESS)
	summary.bake={"groups":group_root.get_child_count(),"surfaces":submissions,"triangles":total_triangles,"near_visible_surfaces_scanned":original_count,"top":game.state.jeep.top,"paint":game.state.paint,"doors":game.state.doorsFitted,"rear_rolled":game.state.rearCurtainRolled}
	var report:=FileAccess.open(OS.get_environment("AK_LOD_AUDIT"),FileAccess.WRITE)
	report.store_string(JSON.stringify(summary,"  "));report.close()
	print("ESTATE_LOD_BAKE ",JSON.stringify(summary))
	group_root.free()
	game.finish(saved)
