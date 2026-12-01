extends "res://adventure/tests/occupant_integration.gd"

func run()->void:
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	if not await wait_for(func():return game.adventure_ready,90):game.finish(1);return
	game.set_process(false)
	var plants=game.vegetation
	var sampled:Dictionary={}
	for node in game.scenery.vegetation_nodes:
		var species:String=node.get_meta("species")
		if not sampled.has(species):sampled[species]=node
	for species in ["coconut-palm-tall","coconut-palm-curved","jackfruit-tree","plantain-fruiting","mango-tree"]:
		var node:MeshInstance3D=sampled[species]
		var catalog:Dictionary=plants.catalog(node)
		check(catalog.keys().any(func(t):return t.w==1.),species+" has detachable fruit")
		node.set_instance_shader_parameter("maturity",.55)
		var ripe:=false
		for day in 365:
			game.scenery.life.days=day
			if catalog.keys().any(func(t):return t.w==1. and plants.ready_organ(node,t)):
				ripe=true;break
		var before:int=plants.debris.size()
		plants.strike(node,Vector3.RIGHT,4.5)
		check(ripe and plants.debris.size()>before,species+" releases attached produce or senescent foliage on impact")
		check(not node.has_meta("fallen"),species+" stays rooted on a moderate hit")
	game.scenery.life.days=46.
	var bush:MeshInstance3D=sampled.Chembarathi
	bush.set_instance_shader_parameter("maturity",.6)
	var found:=false
	for day in range(46,52):
		game.scenery.life.days=day
		game.walker.settle(bush.global_position+Vector3.BACK*.42,0)
		if not plants.flower(game.walker.position).is_empty():found=true;break
	check(found,"An open bloom is reachable")
	if found:
		var flower:Dictionary=plants.flower(game.walker.position)
		check(game.ui_snapshot().prompt.begins_with("Pluck"),"Normal on-foot prompt offers plucking")
		game.request_action("pluck-flower")
		for i in 32:plants.tick(1./30.)
		check(game.scenery.life.flowers_collected.get(flower.node.get_meta("species"),0)==1,"One hand reach collects one bloom")
		check(plants.changes(flower.node).removed.has(flower.tag) and not game.walker.locked,"Taken bloom is hidden and movement resumes")
	if found:
		var state:Dictionary=plants.changes(bush)
		var life=game.scenery.life
		const SAVE="user://plant-contact-test.cfg"
		life.store(SAVE)
		var restored=load("res://scripts/village_life.gd").new()
		restored.restore(SAVE)
		check(restored.flowers_collected==life.flowers_collected and restored.plant_changes==life.plant_changes,"Collection and individual attachment state survive save/load")
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE))
		life.days+=36.
		plants.tick(.05)
		check(state.get("removed",{}).is_empty(),"A plucked bloom can regrow on a later flowering cycle")
	var fern:MeshInstance3D=sampled.Fern
	game.walker.settle(fern.global_position+Vector3.BACK*.4,0.)
	game.walker.velocity=Vector3.FORWARD
	plants.tick(.1)
	check(plants.motion.has(fern),"Walking through a fern bends the foliage")
	var banana:MeshInstance3D=sampled["plantain-fruiting"]
	var proxy_count:int=game.scenery.collision_obstacles.size()
	var at:=banana.global_position
	game.state.impacts=[{"id":11,"kind":"tree","x":at.x,"z":at.z,"nx":-1.,"nz":0.,"speed":9.}]
	plants.tick(.05)
	check(banana.has_meta("fallen") and game.scenery.collision_obstacles.size()==proxy_count,"Log contacts wait for the stem to reach the ground")
	await create_timer(2.2).timeout
	check(game.scenery.collision_obstacles.size()>proxy_count,"Severe plantain impact replaces standing stem with fallen contacts")
	var after:int=game.scenery.collision_obstacles.size()
	plants.tick(.05)
	check(game.scenery.collision_obstacles.size()==after,"Repeated snapshot cannot duplicate fallen contacts")
	var palm:MeshInstance3D=sampled["coconut-palm-curved"]
	var fx=game.jeep.get_node("CollisionEffects")
	plants.fell(palm,Vector3.RIGHT,false)
	var saw_landing:=false
	for frame in 180:
		await physics_frame
		if game.scenery.collision_obstacles.size()>after and not fx.debris.is_empty():
			saw_landing=true
			break
	check(saw_landing,"Curved coconut palm sends its grounded trunk and landing debris on impact")
	game.finish(int(not failures.is_empty()))
