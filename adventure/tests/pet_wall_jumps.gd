extends SceneTree

class Farm extends "res://scripts/scenery.gd":
	func _ready(): pass
	func _process(_dt): pass

var failures:=0
func check(ok:bool,label:String):
	if not ok:
		push_error(label)
		failures+=1

func _initialize(): call_deferred("run")

func run():
	var farm:=Farm.new()
	root.add_child(farm)
	for slot in [1,4]:
		farm.make_home(slot,Vector3(slot*22,0,0))
		var yard=farm.homes[slot].get_node("HomesteadLivestock")
		yard.set_physics_process(false)
		var species:="cat" if slot==1 else "dog"
		var m:Dictionary=yard.flock.filter(func(actor):return actor.id==species)[0]
		if not yard.approach_wall(m):
			check(false,species+" cannot choose a suitable real wall from its home")
			continue
		var rose:=false
		var landed:=false
		var saw:={}
		for i in 1600:
			yard._physics_process(1./60.)
			if m.mode in ["jump_up","jump_down"] and m.jump_time>0.:
				var t:float=m.jump_time/m.jump_duration
				saw[m.mode]=true
				check(m.player.current_animation==m.mode,species+" jump clip out of sync")
				if t<.20:check(m.body.position.distance_to(m.jump_from)<.002,species+" takeoff slid")
				if t>.71:check(m.body.position.distance_to(m.jump_to)<.002,species+" landing slid")
			if m.mode=="perched": rose=true
			if rose and m.mode=="idle":
				landed=true
				break
		check(landed and saw.size()==2,species+" did not complete both directions")
		print(species," round trip ",landed)
	print("PET_WALL_JUMP_FAILURES ",failures)
	quit(failures)
