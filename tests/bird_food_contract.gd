extends SceneTree

var errors:Array[String]=[]

func _initialize()->void:
	call_deferred("run")

func run()->void:
	var game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	await physics_frame
	var flock=game.get_node("WildBirds")
	flock.set_physics_process(false)
	var web=game.get_node("GardenFoodweb")
	game.scenery.life.puddle_mm=1.
	web._process(0.)
	for species in flock.SPECIES:
		var travellers:Array=flock.birds.filter(func(b):return b.id==species)
		if travellers.is_empty():
			errors.append("Missing "+species)
			continue
		var bird:Dictionary=travellers[0]
		var stops:Array=[]
		for i in 2:
			if not flock.depart(bird,false,false,Vector3.INF):
				errors.append("No flight from "+species+" stop "+str(i))
				break
			flock.fly(bird,bird.duration)
			stops.append(bird.site.at)
			if species=="woodpecker" and bird.site.pose!="trunk":errors.append("Flameback left the bark")
			if species=="kingfisher" and not "canal" in str(bird.site.place).to_lower():errors.append("Kingfisher left the canal")
			if species=="kuyil" and bird.site.pose!="branch":errors.append("Koel left tree cover")
		if stops.size()==2 and stops[0].distance_to(stops[1])<1.:errors.append("Duplicate landings "+species)
		if species=="woodpecker":
			flock.feed(bird)
			if bird.get("last_meal")!="bark insects" or flock.bark_ready(bird.site):
				errors.append("Flameback did not deplete bark forage")
			game.scenery.life.days+=1.1
			if not flock.bark_ready(bird.site):errors.append("Bark forage did not recover")
	for species in ["myna","crow","parrot"]:
		var resource: String="fruit" if species=="parrot" else "worm"
		var sites:Array=flock.habitats[species].filter(func(s):return s.get("food","")==resource)
		if sites.size()<web.patches.size():
			errors.append("Food habitats missing for "+species)
			continue
		var bird:Dictionary=flock.birds.filter(func(b):return b.id==species)[0]
		if species=="parrot":
			for site:Dictionary in sites:
				web._pollinate(site.support.get_meta("slot"),site.support.get_meta("flower_index"))
			game.scenery.life.days+=6.
			web._process(0.)
		var visited:=false
		for site:Dictionary in sites:
			if not flock.food_ready(site):continue
			# Isolate the food decision from the random availability of roof perches.
			var old:Array=flock.habitats[species]
			flock.habitats[species]=[site]
			var ok:bool=flock.depart(bird,false,false,Vector3.INF)
			flock.habitats[species]=old
			if not ok:continue
			flock.fly(bird,bird.duration)
			flock.feed(bird)
			if bird.get("last_meal")==resource and not flock.food_ready(site):visited=true
			if visited:break
		if not visited:errors.append(species+" could not fly to and consume " + resource)
	print("BIRD_FOOD ",errors)
	game.finish(0 if errors.is_empty() else 1)
