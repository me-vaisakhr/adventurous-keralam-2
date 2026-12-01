extends SceneTree

const Yard = preload("res://scripts/homestead_livestock.gd")
const Steering = preload("res://scripts/livestock_steering.gd")

class Farm extends "res://scripts/scenery.gd":
	var grade:=0.
	func height_at(x:float,_z:float)->float: return grade*x
	func _ready(): pass
	func _process(_dt): pass

var failures := 0
func check(ok: bool, message: String):
	if not ok:
		failures+=1
		push_error(message)

func _initialize(): call_deferred("run")

func run():
	var farm:=Farm.new()
	root.add_child(farm)
	var yard:=Yard.new()
	farm.add_child(yard)
	yard.scenery=farm
	yard.set_physics_process(false)
	for id in ["cat","dog","cow","calf","ox","hen_buff","hen_red","rooster"]:
		var start:=Vector3(8.*yard.flock.size(),0,-4)
		yard.animal(id,start,start)
		var m:Dictionary=yard.flock.back()
		m.body.rotation=Vector3.ZERO
		m.target=start+Vector3.LEFT*1.8
		yard.pose(m,"walk")
		var worst:=1.
		var pivot_played:=false
		var arrived:=false
		for i in 360:
			var before:Vector3=m.body.position
			var prev_yaw:float=m.body.rotation.y
			arrived=Steering.step(yard,m,1./60.,.85)
			yard.play_stride(m,m.stride_speed)
			var displacement:=yard.flat(m.body.position-before)
			if displacement.length()>.00005:
				worst=minf(worst,displacement.normalized().dot(m.body.basis.x))
			elif absf(angle_difference(prev_yaw,m.body.rotation.y))>.02 and m.player.speed_scale>.1:
				pivot_played=true
			if arrived: break
		check(worst>.98,id+" slid across or against its facing direction: "+str(worst))
		check(pivot_played,id+" pivot needs an active step")
		check(arrived,id+" failed to finish a 180-degree reversal")
		for gait in yard.GAITS[id]:
			yard.play_stride(m,yard.GAITS[id][gait])
			check(m.player.current_animation==gait and is_equal_approx(m.player.speed_scale,1.),id+" authored "+gait+" cadence")
	var cow:Dictionary=yard.flock[2]
	yard.pose(cow,"lie")
	yard.go(cow,cow.body.position+Vector3.RIGHT*2.,"flee",1.55)
	var resting:Vector3=cow.body.position
	yard.sense_time=100.
	yard.weather_timer=100.
	for tick in 115: yard._physics_process(1./60.)
	check(cow.player.current_animation=="rise" and cow.body.position.is_equal_approx(resting),"Resting cow rises before moving")
	for tick in 110: yard._physics_process(1./60.)
	check(cow.body.position.distance_to(resting)>.01,"Cow resumes travel after rising")
	farm.grade=.18
	cow.body.position.x+=.3
	cow.body.rotation.y=0.
	for tick in 30: Steering.align_to_ground(yard,cow,1./60.)
	check(absf(cow.model.rotation.z-atan(.18))<.01,"Uphill body pitch follows hoof support")
	print("LIVESTOCK_TURN_FAILURES ",failures)
	quit(1 if failures else 0)
