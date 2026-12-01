extends SceneTree

const Walker = preload("res://adventure/walker.gd")
const Yard = preload("res://scripts/homestead_livestock.gd")
const Steering = preload("res://scripts/livestock_steering.gd")

class Farm extends "res://scripts/scenery.gd":
	func _ready(): pass
	func _process(_dt): pass
	func height_at(_x:float,_z:float)->float: return 2.

class Game extends Node3D:
	var walker: CharacterBody3D
	var policy = self
	func is_on_foot() -> bool: return true

func _initialize(): call_deferred("run")

func run():
	var game := Game.new()
	root.add_child(game)
	var farm := Farm.new()
	game.add_child(farm)
	var yard := Yard.new()
	farm.add_child(yard)
	yard.scenery = farm
	yard.set_physics_process(false)
	var ground := StaticBody3D.new()
	game.add_child(ground)
	yard.collision_box(ground,Vector3(0,1.5,0),Vector3(30,1,30))
	var player := Walker.new()
	game.add_child(player)
	game.walker = player
	player.set_physics_process(false)
	var failures := 0
	for id in Yard.RADII:
		yard.animal(id,Vector3(0,0,4),Vector3(0,0,4))
		var member:Dictionary=yard.flock.back()
		var body:Node3D=member.body
		var bounds:AABB=Yard.CONTACT_BOUNDS[id]
		body.rotation.y=PI*.5
		await physics_frame
		for axis in [Vector3.RIGHT,Vector3.LEFT,Vector3.BACK]:
			var approach:Vector3=body.basis*axis
			player.global_position=body.global_position+approach*2.
			player.velocity=Vector3.ZERO
			player.set_controls(Vector2(-approach.x,-approach.z),0.,true)
			var contact:=false
			var highest:=player.position.y
			for i in 100:
				await physics_frame
				player._physics_process(1./60.)
				highest=maxf(highest,player.position.y)
				for j in player.get_slide_collision_count():
					if player.get_slide_collision(j).get_collider()==body:
						contact=true
			var edge:float=maxf(bounds.position.dot(axis),bounds.end.dot(axis))
			var separation:float=(player.position-body.position).dot(approach)-edge
			if not contact or separation<player.capsule.shape.radius-.025 or highest>2.06:
				push_error("Walker crossed or mounted %s from %s" % [id,axis])
				failures+=1
		var flank:float=bounds.end.z+player.capsule.shape.radius+.06
		for offset:Vector3 in [Vector3.RIGHT*2.,Vector3(bounds.position.x*.7,0,flank),Vector3(bounds.end.x*.7,0,flank)]:
			# Drive a live steering target through the stationary player.
			body.position=Vector3(0,2,4)
			member.erase("route_goal")
			member.walk_velocity=Vector2.ZERO
			body.rotation.y=0.
			player.position=body.position+offset
			member.target=body.position+offset.normalized()*4.
			var start:=body.position
			var clipped:=false
			var query:=PhysicsShapeQueryParameters3D.new()
			query.shape=player.capsule.shape
			query.transform=player.capsule.global_transform
			query.collision_mask=1
			for i in 260:
				Steering.step(yard,member,1./60.,1.7)
				await physics_frame
				for hit in player.get_world_3d().direct_space_state.intersect_shape(query):
					if hit.collider==body: clipped=true
			if clipped or (offset==Vector3.RIGHT*2. and body.position.distance_to(start)<1.):
				push_error("Moving %s clipped or stalled near walker at %s" % [id,offset])
				failures+=1
		yard.flock.clear()
		body.free()
	print("WALKER_LIVESTOCK_FAILURES ",failures)
	quit(1 if failures else 0)
