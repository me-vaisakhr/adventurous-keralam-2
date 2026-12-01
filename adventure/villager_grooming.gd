extends Node3D
## Attach all styles to the rendered character's skin binds, including the
## first-person camera's exterior-only layer for hair around the face.
const HAIR := ["Short","Long braid","Pinned up","Hair bun","Bald"]
const FACE := ["Clean-shaven","Moustache","Short beard","Beard and moustache"]
var pieces := {}
var fibre_materials: Array[ShaderMaterial] = []
var target: Skeleton3D
var hair_materials: Array[StandardMaterial3D] = []

func setup(rig:Skeleton3D,female:bool) -> void:
	target=rig
	var path:="res://humans/assets/configurable-female.glb" if female else "res://humans/assets/configurable-human.glb"
	var source:Node3D=load(path).instantiate()
	for label in ["HairShort","HairLong","Moustache"]:
		var original:MeshInstance3D=source.find_child(label,true,false)
		var part:=_piece(label,original.mesh,original.skin)
		var mat:StandardMaterial3D=original.get_active_material(0).duplicate()
		if label!="Moustache":
			mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			mat.alpha_scissor_threshold=.4
			mat.cull_mode=BaseMaterial3D.CULL_DISABLED
		part.set_surface_override_material(0,mat)
		hair_materials.append(mat)
	var body:MeshInstance3D=source.find_child("HumanBody",true,false)
	var lip_y:=1.38 if female else 1.482
	var chin_z:=.122 if female else .13
	var beard:=_piece("Beard",_jaw_mesh(body,lip_y,chin_z),body.skin)
	var hair:=ShaderMaterial.new()
	hair.shader=preload("res://adventure/grooming.gdshader")
	var beard_hair:ShaderMaterial=hair.duplicate()
	beard_hair.set_shader_parameter("jaw",true)
	beard.material_override=beard_hair
	fibre_materials.assign([hair,beard_hair])
	var y:=1.459 if female else 1.57
	var z:=-.044 if female else -.061
	for label in ["Bun","Twist","Pin"]:
		var centre:=Vector3(0,y,z)
		var radii:=Vector3(.053,.05,.043)
		if label=="Twist":radii=Vector3(.032,.063,.030)
		if label=="Pin":
			centre+=Vector3(.015,.01,-.023)
			radii=Vector3(.038,.0025,.0025)
		var mat:Material=hair
		if label=="Pin":
			mat=StandardMaterial3D.new()
			mat.albedo_color=Color("#bc955e")
			mat.metallic=.6
		var piece:=_piece(label,_updo_mesh(body,centre,radii,label),body.skin)
		piece.material_override=mat
	source.free()

func _piece(label:String,geometry:Mesh,skin:Skin)->MeshInstance3D:
	var part:=MeshInstance3D.new()
	part.name=label;part.mesh=geometry;part.skin=skin;part.layers=4
	add_child(part);part.skeleton=part.get_path_to(target)
	pieces[label]=part
	return part

func _jaw_mesh(body:MeshInstance3D,lip_y:float,chin_z:float)->ArrayMesh:
	var data:=body.mesh.surface_get_arrays(0)
	var points:PackedVector3Array=data[Mesh.ARRAY_VERTEX]
	var normals:PackedVector3Array=data[Mesh.ARRAY_NORMAL]
	var indices:PackedInt32Array=data[Mesh.ARRAY_INDEX]
	var kept:=PackedInt32Array()
	for i in range(0,indices.size(),3):
		var p:Vector3=(points[indices[i]]+points[indices[i+1]]+points[indices[i+2]])/3.
		var x:=absf(p.x)
		var cheek:=lip_y-.012+smoothstep(.020,.07,x)*.061
		if p.y<lip_y-.065 or p.y>cheek+.018 or p.z<chin_z-.062:continue
		kept.append_array(indices.slice(i,i+3))
	var face_uv:=PackedVector2Array()
	for i in points.size():
		face_uv.append(Vector2(points[i].x,points[i].y-lip_y))
		points[i]+=normals[i]*.0016
	data[Mesh.ARRAY_TEX_UV2]=face_uv
	data[Mesh.ARRAY_VERTEX]=points;data[Mesh.ARRAY_INDEX]=kept
	var mesh:=ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data,[],{},body.mesh.surface_get_format(0)&Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS)
	return mesh

func _updo_mesh(body:MeshInstance3D,centre:Vector3,radii:Vector3,label:String)->ArrayMesh:
	var head:=0
	for i in body.skin.get_bind_count():
		if body.skin.get_bind_name(i)==&"head":head=i;break
	var sphere:=SphereMesh.new()
	sphere.radial_segments=40;sphere.rings=20;sphere.radius=1.;sphere.height=2.
	var data:=sphere.get_mesh_arrays()
	var vertices:PackedVector3Array=data[Mesh.ARRAY_VERTEX]
	var bones:=PackedInt32Array();var weights:=PackedFloat32Array()
	var angle:=.30 if label=="Pin" else -.2
	for i in vertices.size():
		var p:=vertices[i]
		var groove:=1. if label=="Pin" else 1.+.035*cos(atan2(p.y,p.x)*13.+p.z*3.)
		vertices[i]=centre+(radii*p*groove).rotated(Vector3.BACK,angle)
		bones.append_array(PackedInt32Array([head,0,0,0]));weights.append_array(PackedFloat32Array([1,0,0,0]))
	data[Mesh.ARRAY_BONES]=bones;data[Mesh.ARRAY_WEIGHTS]=weights;data[Mesh.ARRAY_VERTEX]=vertices
	var result:=ArrayMesh.new();result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data)
	return result

func apply(hair:int,facial:int,maturity:float)->void:
	pieces.HairShort.visible=hair in [0,2,3]
	pieces.HairLong.visible=hair==1
	pieces.Twist.visible=hair==2;pieces.Pin.visible=hair==2
	pieces.Bun.visible=hair==3
	pieces.Beard.visible=facial in [2,3]
	pieces.Moustache.visible=facial in [1,3]
	for mat in fibre_materials:mat.set_shader_parameter("grey",maturity)
	for mat in hair_materials:
		mat.emission_enabled=maturity>.001
		mat.emission=Color(.22,.21,.19)*maturity
		mat.emission_energy_multiplier=.65
