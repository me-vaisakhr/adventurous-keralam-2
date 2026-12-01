extends SceneTree

class Farm extends "res://scripts/scenery.gd":
	func _ready(): pass
	func _process(_dt): pass

const Steering = preload("res://scripts/livestock_steering.gd")
func _initialize(): call_deferred("run")

func run():
	var farm:=Farm.new()
	root.add_child(farm)
	farm.make_home(1,Vector3.ZERO)
	var home=farm.homes[1]
	var yard=home.get_node("HomesteadLivestock")
	yard.set_physics_process(false)
	var cat:Dictionary=yard.flock.filter(func(m):return m.id=="cat")[0]
	var door:Dictionary=home.fixtures[1]
	var frame:Node3D=door.frame
	var point:=frame.to_global(Vector3(0,.03,-.1))
	cat.body.global_position=point
	var p:=Steering.planar(point)
	Steering.refresh_obstacles(yard,cat,p)
	var shut:=Steering.clearance(yard,cat,p,point.y,null)
	var approach:=frame.to_global(Vector3(0,0,1.18))
	var prevented:bool=home.use_fixture("home-1-1",approach)=="An animal is in the doorway."
	cat.body.position=cat.start
	var opened:bool=home.use_fixture("home-1-1",approach).begins_with("Open")
	var reserved:=Steering.clearance(yard,cat,p,point.y,null)
	await create_timer(.7).timeout
	var clear:=Steering.clearance(yard,cat,p,point.y,null)
	var ok:=shut<0 and prevented and opened and reserved<0 and clear>0
	print("ANIMAL_DOOR_CONTACT ",ok," closed=",shut," swing=",reserved," open=",clear)
	quit(0 if ok else 1)
