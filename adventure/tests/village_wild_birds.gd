extends SceneTree

var errors:Array[String]=[]

func _initialize()->void:
	call_deferred("run")

func run()->void:
	var game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	await physics_frame
	var flock=game.get_node_or_null("WildBirds")
	if flock==null:
		push_error("Adventure scene did not create WildBirds")
		quit(1)
		return
	flock.set_physics_process(false)
	var counts:Dictionary={}
	var flights:Dictionary={}
	for bird in flock.birds:
		counts[bird.id]=int(counts.get(bird.id,0))+1
		if bird.model.find_child("WingL",true,false)==null:
			errors.append(bird.id+" missing wing geometry")
		if flights.has(bird.id):continue
		if flock.depart(bird,false,false,Vector3.INF):
			var destination:Vector3=bird.goal.at
			flock.fly(bird,bird.duration*.5)
			if bird.model._left.get_blend_shape_value(0)<.9:errors.append(bird.id+" folded in flight")
			flock.fly(bird,bird.duration)
			if bird.motion!="rest" or bird.actor.global_position.distance_to(destination)>.01:
				errors.append(bird.id+" missed perch")
			flights[bird.id]=true
	for id in flock.SPECIES:
		if counts.get(id,0)!=flock.SPECIES[id][0]:errors.append(id+" population mismatch")
		if not flights.has(id):errors.append(id+" could not find a flight path")
	print("BIRD POPULATION ",counts," FLIGHTS ",flights," ERRORS ",errors)
	quit(0 if errors.is_empty() else 1)
