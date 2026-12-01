extends SceneTree

class Interior extends "res://scripts/scenery.gd":
	func _ready()->void: pass
	func _process(_dt:float)->void: pass

class HouseCollisions extends "res://adventure/world_extension.gd":
	func _build_terrain()->void: pass

func _initialize()->void:
	call_deferred("run")

func walk_to(walker, point:Vector2)->bool:
	for frame in 570:
		var offset:=point-Vector2(walker.position.x,walker.position.z)
		if offset.length()<.065:return true
		walker.set_controls(offset.normalized(),0.,false)
		await physics_frame
	print("Blocked at ",walker.position," going to ",point)
	return false

func run()->void:
	var scenery:=Interior.new()
	root.add_child(scenery)
	scenery.make_home(2,Vector3(25,0,0))
	var world:=HouseCollisions.new()
	root.add_child(world)
	world._source=scenery
	world.build_collisions()
	var home=scenery.homes[2]
	var ok:=true
	# A walker approaches from the room beside the stairs, ascends on either edge,
	# crosses onto the upstairs floor, then walks the same route in reverse.
	for edge in [-.28,.28]:
		var walker=preload("res://adventure/walker.gd").new()
		root.add_child(walker)
		var foot:=Vector2(home.front.x+home.width*.5-.91+float(edge),home.front.z-1.16)
		walker.position=Vector3(foot.x-1.7,home.floor_at.y+.03,foot.y)
		if edge>0: walker.fit_profile([65,94,193,100])
		for tick in 10:await physics_frame
		var landing:=Vector2(foot.x,home.front.z-8.55)
		var gallery:=landing-Vector2(1.1,0)
		var entered:=await walk_to(walker,foot)
		var climbed:=entered and await walk_to(walker,landing)
		var crossed:=climbed and await walk_to(walker,gallery)
		ok=ok and crossed and walker.position.y>home.floor_at.y+3.22
		var descended:=crossed and await walk_to(walker,landing) and await walk_to(walker,foot)
		ok=ok and descended and absf(walker.position.y-home.floor_at.y)<.10
		print("Stair approach ",edge," entered ",entered," climbed ",climbed," crossed ",crossed," descended ",descended)
		walker.free()
	print("MANA_STAIR_WALK ", "PASS" if ok else "FAIL")
	quit(0 if ok else 1)
