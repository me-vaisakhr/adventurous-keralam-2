extends Node3D

const MODEL = preload("res://humans/assets/configurable-female.glb")

var model: Node3D
var skeleton: Skeleton3D

func assemble(blouse_colour: Color) -> void:
	model = MODEL.instantiate()
	add_child(model)
	skeleton = model.find_children("*", "Skeleton3D", true, false)[0]
	for part in model.find_children("*", "MeshInstance3D", true, false):
		part.visible = part.name not in [&"HairShort", &"Moustache", &"Mundu"]
		if part.name in [&"HumanBody", &"Eyes", &"Brows", &"HairLong"]:
			for index in part.mesh.get_surface_count():
				var mat: StandardMaterial3D = part.get_active_material(index).duplicate()
				if part.name == &"HairLong" or part.name == &"Brows":
					mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
					mat.alpha_scissor_threshold = .4
					mat.cull_mode = BaseMaterial3D.CULL_DISABLED
				else:
					mat.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
					mat.albedo_color.a = 1.
				if part.name == &"HumanBody":
					mat.albedo_color = Color("#b48870")
				part.set_surface_override_material(index, mat)
		if part.name == &"Neriyathu":
			part.mesh = preload("res://adventure/assets/fitted-pallu.res")
		if part.name == &"EverydayClothes":
			var cotton: StandardMaterial3D = part.get_active_material(0).duplicate()
			cotton.albedo_color = blouse_colour
			cotton.roughness = 0.9
			part.set_surface_override_material(0, cotton)
