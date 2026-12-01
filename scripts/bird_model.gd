extends Node3D
## Metre-scale adult birds. Local -Z points toward the bill. Origin is at the toes.
## Each wing has a folded-to-extended shape key and an independent shoulder pivot.

const SPECIES := ["crow", "parrot", "myna", "kingfisher", "woodpecker", "pigeon", "kuyil"]
const COMMON_NAMES := {
	"house_crow": "crow", "rose_ringed_parakeet": "parrot", "common_myna": "myna",
	"white_throated_kingfisher": "kingfisher", "black_rumped_flameback": "woodpecker",
	"rock_pigeon": "pigeon", "asian_koel": "kuyil", "male_asian_koel": "kuyil"
}

static var _scenes: Dictionary = {}
var _art: Node3D
var _left: MeshInstance3D
var _right: MeshInstance3D
var _feet: Node3D

func configure(species_id: String) -> void:
	var id := String(COMMON_NAMES.get(species_id, species_id))
	if not SPECIES.has(id):
		push_error("Unknown bird species %s" % species_id)
		return
	if not _scenes.has(id):
		var path := "res://assets/birds/%s.glb" % id
		var packed: PackedScene
		if ResourceLoader.exists(path, "PackedScene"):
			packed = load(path) as PackedScene
		else:
			# Direct launches from a fresh project can precede the editor's import.
			var doc := GLTFDocument.new()
			var state := GLTFState.new()
			if doc.append_from_file(path, state) != OK:
				push_error("Missing bird mesh %s" % path)
				return
			var root := doc.generate_scene(state)
			packed = PackedScene.new()
			var result := packed.pack(root)
			root.free()
			if result != OK:
				push_error("Could not pack bird mesh %s" % path)
				return
		_scenes[id] = packed
	if is_instance_valid(_art):
		_art.free()
	_art = (_scenes[id] as PackedScene).instantiate()
	add_child(_art)
	# Godot can import glTF COLOR_0 into the mesh with the material flag disabled.
	for part in _art.find_children("*", "MeshInstance3D", true, false):
		var mesh: Mesh = (part as MeshInstance3D).mesh
		var material := mesh.surface_get_material(0) as BaseMaterial3D
		if material:
			material.vertex_color_use_as_albedo = true
			material.vertex_color_is_srgb = false
	_left = _art.find_child("WingL", true, false) as MeshInstance3D
	_right = _art.find_child("WingR", true, false) as MeshInstance3D
	_feet = _art.find_child("Feet", true, false) as Node3D
	pose(0.0, 0.0)

func pose(flight_amount: float, flap_phase_radians: float) -> void:
	if _left == null or _right == null:
		return
	var extension := clampf(flight_amount, 0.0, 1.0)
	var stroke := (0.09 + sin(flap_phase_radians) * 0.82) * extension
	_left.set_blend_shape_value(0, extension)
	_right.set_blend_shape_value(0, extension)
	_left.rotation.z = -stroke
	_right.rotation.z = stroke
	_feet.rotation.x = -extension * 0.97
	_art.rotation.x = -extension * 0.32
