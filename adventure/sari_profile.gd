extends RefCounted
## Transfer the authored body-build deltas onto the adventure's fitted meshes.
## Bake on profile changes so skinning, cloth contacts and first person agree.
static func shape(part: MeshInstance3D, shapes: Mesh, weight: float, meera_face: bool) -> void:
	if not part.has_meta("sari_neutral"): part.set_meta("sari_neutral",part.mesh)
	var neutral: Mesh = part.get_meta("sari_neutral")
	var output := ArrayMesh.new()
	var key := 0
	for i in shapes.get_blend_shape_count():
		if shapes.get_blend_shape_name(i) == ("BuildPlus" if weight>=0 else "BuildMinus"): key=i
	for surface in neutral.get_surface_count():
		var a := neutral.surface_get_arrays(surface)
		var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var base: PackedVector3Array = shapes.surface_get_arrays(surface)[Mesh.ARRAY_VERTEX]
		var target: PackedVector3Array = shapes.surface_get_blend_shape_arrays(surface)[key][Mesh.ARRAY_VERTEX]
		assert(target.size()==v.size())
		for i in v.size():
			v[i] += (target[i]-base[i])*absf(weight)
			if meera_face and part.name == &"StudyBody":
				var pt := base[i]
				var front := smoothstep(.035,.085,pt.z)
				var jaw := smoothstep(1.328,1.355,pt.y)*(1.-smoothstep(1.373,1.42,pt.y))
				v[i].x -= pt.x*.13*jaw*front
				var cheek := exp(-pow((pt.y-1.424)/.022,2.)-pow((absf(pt.x)-.042)/.022,2.))
				v[i].z += .0035*cheek*front
				var corner := exp(-pow((pt.y-1.384)/.010,2.)-pow((absf(pt.x)-.021)/.009,2.))
				v[i].y += .0015*corner*front
		if part.name == &"StudyBody" and surface==2:
			var lips := part.get_active_material(surface) as StandardMaterial3D
			lips.albedo_color = Color("#aa776c") if meera_face else Color("#b48870")
		a[Mesh.ARRAY_VERTEX] = v
		if part.name == &"HumanBody" and surface==0:
			# Keep the full fitted torso for cloth guides. The resident body is
			# otherwise visible through the close wrap where the seat bends.
			var triangles: PackedInt32Array=a[Mesh.ARRAY_INDEX]
			part.set_meta("torso_triangles",triangles)
			var bones: PackedInt32Array=a[Mesh.ARRAY_BONES]
			var weights: PackedFloat32Array=a[Mesh.ARRAY_WEIGHTS]
			var influences := int(bones.size()/v.size())
			var leg_binds := PackedByteArray()
			leg_binds.resize(part.skin.get_bind_count())
			for bind in leg_binds.size():
				var joint := String(part.skin.get_bind_name(bind))
				leg_binds[bind]=int(joint=="pelvis" or joint.begins_with("spine_") or joint.begins_with("thigh_") or joint.begins_with("calf_"))
			var hidden := PackedByteArray()
			hidden.resize(v.size())
			for id in v.size():
				if base[id].y>=.915 or base[id].y<.16: continue
				var coverage := 0.
				for j in influences:
					if leg_binds[bones[id*influences+j]]: coverage+=weights[id*influences+j]
				hidden[id]=int(coverage>.72)
			var visible_faces := PackedInt32Array()
			for k in range(0,triangles.size(),3):
				if not (hidden[triangles[k]] and hidden[triangles[k+1]] and hidden[triangles[k+2]]):
					visible_faces.append_array(triangles.slice(k,k+3))
			a[Mesh.ARRAY_INDEX]=visible_faces
		if part.name == &"EverydayClothes":
			var colors := PackedColorArray()
			colors.resize(v.size())
			for i in v.size():
				var pt := base[i]
				var across := minf(absf(pt.x)/.112,1.)
				var neckline := 1.195+.125*(1.-sqrt(maxf(0.,1.-across*across)))
				var cut := minf(pt.y-neckline,.030-pt.z)
				colors[i]=Color(1.,1.,1.,clampf(.5-cut/.12,0.,1.))
			a[Mesh.ARRAY_COLOR]=colors
			var cotton: StandardMaterial3D=part.get_active_material(surface)
			cotton.vertex_color_use_as_albedo=true
			cotton.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
			cotton.alpha_scissor_threshold=.5
		output.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a,[],{},neutral.surface_get_format(surface)&Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS)
		output.surface_set_material(surface,neutral.surface_get_material(surface))
	part.mesh = output

static func apply(model: Node3D, values: Array, meera_face: bool = false) -> void:
	var load_ratio := float(values[1])/62. * pow(166./float(values[2]),2.)
	var weight := clampf((load_ratio-1.)/(.68 if load_ratio>=1 else .48),-1.,1.)
	if model.get_meta("sari_build",2.) == weight and model.get_meta("meera_face",false)==meera_face: return
	var original = preload("res://humans/assets/configurable-female.glb").instantiate()
	for name in ["HumanBody","EverydayClothes","Neriyathu"]:
		var part = model.find_child("StudyBody" if name=="HumanBody" and model.has_node("StudyBody") else name,true,false)
		shape(part,original.find_child(name,true,false).mesh,weight,meera_face)
	model.set_meta("sari_build",weight)
	model.set_meta("meera_face",meera_face)
	original.free()
