extends SceneTree

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var game = load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	await physics_frame
	var gardens = game.get_node("HouseholdGardens")
	var web = game.get_node("GardenFoodweb")
	var squirrels = game.get_node("PalmSquirrels")
	var errors: Array[String] = []
	if gardens.beds.size()<3 or web.patches.size()!=gardens.beds.size():
		errors.append("Garden beds and wildlife patches disagree")
	if squirrels.squirrels.is_empty():
		errors.append("No occupied squirrel territories")
	game.scenery.life.puddle_mm=1.
	web._process(0.)
	var reached := false
	for yard in game.find_children("HomesteadLivestock","Node3D",true,false):
		for member in yard.flock:
			if not yard.poultry(member.id) or not yard.visit_litter(member): continue
			for i in 600:
				if yard.Steering.step(yard,member,1./60.,.43): break
			var site: Node3D=member.litter_site
			if member.body.global_position.distance_to(site.global_position)<.55 and web.take_worm(site):
				reached=true
				if web.take_worm(site): errors.append("Two hens consumed the same worm")
				break
		if reached: break
	if not reached: errors.append("No poultry reached a surfaced worm")
	print("ECOSYSTEM beds=",gardens.beds.size()," squirrels=",squirrels.squirrels.size()," worm reached=",reached," errors=",errors)
	game.finish(0 if errors.is_empty() else 1)
