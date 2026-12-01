extends SceneTree
class Farm extends "res://scripts/scenery.gd":
	func _ready(): pass
	func _process(_dt): pass

var failures:=0
func check(ok: bool, label: String):
	if not ok:
		failures+=1
		push_error(label)

func _initialize(): call_deferred("run")

func run():
	var farm:=Farm.new()
	root.add_child(farm)
	farm.make_home(5,Vector3(-5,0,-8.5))
	var yard=farm.homes[5].get_node("HomesteadLivestock")
	yard.set_physics_process(false)
	await physics_frame
	var members:Dictionary={}
	for m in yard.flock: members[m.id]=m
	for id in ["cat","dog","hen_buff"]:
		if not members.has(id):
			var spot:Vector3=yard.VERGE[id]
			yard.animal(id,spot,spot)
			members[id]=yard.flock.back()
	var cat:Dictionary=members.cat
	var dog:Dictionary=members.dog
	var hen:Dictionary=members.hen_buff
	cat.body.rotation.y=0.
	dog.body.rotation.y=0.
	var forward:Vector3=cat.body.basis.x
	var side:Vector3=forward.rotated(Vector3.UP,.58)
	var passer:Vector3=cat.body.position+side*4.5
	yard.stimuli.assign([{"at":passer,"horn":false,"vehicle":false,"speed":1.3,"velocity":side*1.3}])
	yard.notice(cat)
	check(cat.mode=="watch","Moving person draws attention outside the quiet approach radius")
	for i in 8: yard.update_gaze(cat,.04)
	check(absf(cat.look_yaw)>.25,"Animal visibly turns its head toward a passerby")
	yard.stimuli[0].speed=3.2
	yard.stimuli[0].velocity=side*3.2
	yard.notice(cat)
	check(cat.mode=="watch","Runner moving away is monitored")
	yard.stimuli[0].velocity=-side*3.2
	yard.notice(cat)
	check(cat.mode=="flee","Runner closing the same distance provokes retreat")
	var barrier:=StaticBody3D.new()
	yard.add_child(barrier)
	barrier.position=cat.body.position+forward*2.+Vector3.UP*.8
	yard.collision_box(barrier,Vector3.ZERO,Vector3(1.5,1.6,1.5))
	await physics_frame
	await physics_frame
	check(not yard.perceive(cat,cat.body.position+forward*4.,6.,false),"Solid wall blocks sight")
	check(yard.perceive(cat,cat.body.position+forward*4.,6.,true),"Loud cue can be heard behind wall")
	barrier.queue_free()
	var close:Vector3=cat.body.position+cat.body.basis.x*.7
	yard.stimuli.assign([{"at":close,"horn":false,"vehicle":false,"speed":0.}])
	yard.notice(cat)
	check(cat.mode=="flee" and cat.target.distance_to(close)>cat.body.position.distance_to(close),"Cat retreats away from a close approach")
	var caller:Vector3=dog.body.position+dog.body.basis.x*3.
	yard.stimuli[0].at=caller
	for pair in [["calm","watch"],["friendly","follow"],["territorial","pursue"]]:
		dog.temperament=pair[0]
		yard.notice(dog)
		check(dog.mode==pair[1],"Dog temperament "+str(pair))
	yard.stimuli.assign([{"at":hen.body.position+Vector3.LEFT*7.,"speed":5.,"vehicle":true,"horn":true}])
	yard.notice(hen)
	check(hen.mode=="flee" and hen.hop>0.,"A horn startles the hen into a flapping escape")
	yard.sense_time=100.
	yard._physics_process(.10)
	check(hen.model.position.y>.1,"Bird actually leaves ground during escape")
	for i in 12: yard._physics_process(.05)
	check(absf(hen.model.position.y)<.001,"Bird lands after a short flight")
	farm.make_home(1,Vector3(25,0,0))
	var cattle=farm.homes[1].get_node("HomesteadLivestock")
	var calf:Dictionary=cattle.flock[1]
	calf.body.position=cattle.flock[0].body.position+Vector3.RIGHT*3.
	cattle.notice(calf)
	check(calf.mode=="follow","Calf regroups with cow")
	print("ANIMAL_REACTION_FAILURES ",failures)
	quit(1 if failures else 0)
