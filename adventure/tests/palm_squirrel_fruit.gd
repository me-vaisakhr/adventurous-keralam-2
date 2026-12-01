extends SceneTree

class Village extends Node3D:
	var scenery := Ground.new()

class Ground extends Node3D:
	var life := preload("res://scripts/village_life.gd").new()

func _initialize() -> void: call_deferred("run")

func run() -> void:
	var game:=Village.new()
	root.add_child(game)
	game.add_child(game.scenery)
	var tree:=MeshInstance3D.new()
	tree.mesh=SphereMesh.new()
	tree.set_meta("species","mango-tree")
	game.scenery.add_child(tree)
	var manager:=preload("res://scripts/palm_squirrels.gd").new()
	game.add_child(manager)
	manager.set_physics_process(false)
	manager.game=game
	var life=game.scenery.life
	life.days=40.
	var ok:=not manager.tree_fruit_available(tree)
	life.days=190.
	ok=manager.take_ground_fruit(tree) and ok
	ok=not manager.take_ground_fruit(tree) and ok
	ok=manager.take_tree_fruit(tree) and ok
	ok=manager.take_tree_fruit(tree) and ok
	ok=not manager.take_tree_fruit(tree) and ok
	var path:="/tmp/palm-fruit-cycle-%d.cfg"%OS.get_process_id()
	life.store(path)
	var saved:=FileAccess.file_exists(path)
	var restored:=preload("res://scripts/village_life.gd").new()
	restored.restore(path)
	DirAccess.remove_absolute(path)
	game.scenery.life=restored
	var persisted:=not manager.ground_fruit_available(tree) and not manager.tree_fruit_available(tree) and restored.days==190.
	restored.days+=2.
	var renewed:=manager.ground_fruit_available(tree) and manager.tree_fruit_available(tree)
	print("PALM_FRUIT seasonal/shared depletion=",ok," save=",saved," reload=",persisted," renewal=",renewed)
	quit(0 if ok and saved and persisted and renewed else 1)
