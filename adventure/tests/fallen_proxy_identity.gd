extends "res://adventure/tests/occupant_integration.gd"

func run()->void:
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	if not await wait_for(func():return game.adventure_ready,90):
		game.finish(1)
		return
	game.set_process(false)
	var stem:MeshInstance3D
	for plant in game.scenery.vegetation_nodes:
		if plant.get_meta("species")=="plantain-fruiting" and int(plant.get_meta("proxy"))>=0:
			stem=plant
			break
	if not stem:
		check(false,"Fixture contains a solid plantain")
		game.finish(1)
		return
	var proxies:Array=game.scenery.collision_obstacles
	var count_before:=proxies.size()
	var stump:Dictionary=proxies[int(stem.get_meta("proxy"))]
	var stem_id:String=stump.obstacleId
	game.vegetation.fell(stem,Vector3.RIGHT,true)
	check(proxies.size()>count_before and stump.obstacleId==stem_id,"Felling preserves the stump identity and registers the downed stem")
	var valid:=true
	for i in range(count_before,proxies.size()):
		var segment:Dictionary=proxies[i]
		valid=valid and segment.owner==stem_id+"/fallen" and segment.obstacleId==segment.owner+"/"+str(i-count_before)
	check(valid,"Each downed segment identifies its original stem and position along it")
	game.finish(int(not failures.is_empty()))
