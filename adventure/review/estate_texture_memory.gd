extends Node

func _ready()->void:
	var valid:=await preload("res://scripts/estate_house_materials.gd").measure_textures()
	get_tree().quit(0 if valid else 1)
