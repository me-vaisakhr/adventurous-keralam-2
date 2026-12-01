extends SceneTree

class Interior extends "res://scripts/scenery.gd":
	func _ready()->void: pass
	func _process(_dt:float)->void: pass

var failures:=0

func check(ok:bool,message:String)->void:
	if not ok:
		failures+=1
		push_error(message)

func _initialize()->void:call_deferred("run")

func run()->void:
	var scenery:=Interior.new()
	root.add_child(scenery)
	var layout=preload("res://scripts/house_layout.gd")
	for slot in layout.PLANS.size():
		scenery.make_home(slot,Vector3(slot*40.,0,0))
		var home=scenery.homes[slot]
		home.powered=true
		home.refresh()
		check(not home.light.visible,"Fresh house light must stay off when power returns")
		check(home.find_children("*","Label3D",false,false).size()==(1 if slot==5 else 0),"House sign at slot %d"%slot)
		var doors:=0
		var operated:Array=[]
		await physics_frame
		await physics_frame
		for i in home.fixtures.size():
			var fixture:Dictionary=home.fixtures[i]
			if fixture.type not in ["door","shutter"]:continue
			check(not fixture.target,"Fresh leaves should be closed")
			if fixture.type=="door":
				doors+=1
				var frame:Node3D=fixture.frame
				# The offset puts the ray across the timber rather than the centre seam.
				var start:=frame.to_global(Vector3(.09,1.,.70))
				var end:=frame.to_global(Vector3(.09,1.,-.70))
				var ray:=PhysicsRayQueryParameters3D.create(start,end)
				var space:=frame.get_world_3d().direct_space_state
				var hit:=space.intersect_ray(ray)
				check(fixture.leaves.has(hit.get("collider")),"Closed door must obstruct the opening")
				var approach:=frame.to_global(Vector3(0,0,1.18))
				var id:="home-%d-%d"%[slot,i]
				check(home.use_fixture(id,approach).begins_with("Open"),"Door usable at its approach "+id)
				operated.append([ray,fixture,id])
		await create_timer(.65).timeout
		await physics_frame
		for entry in operated:
			var frame:Node3D=entry[1].frame
			var hit:=frame.get_world_3d().direct_space_state.intersect_ray(entry[0])
			check(hit.is_empty(),"Open doorway must clear its walk-through line "+entry[2])
			check(absf(entry[1].leaves[0].rotation.y)>1.4,"Door must swing fully open")
			check(home.use_fixture(entry[2],frame.to_global(Vector3(0,0,-1.28))).begins_with("Close"),"Door usable from reverse approach "+entry[2])
		check(doors==(4 if slot in [1,2,3] else 2 if slot==0 else 3),"Missing fitted doors in slot %d"%slot)
		check(home.fixtures[1].has("bolt") and home.fixtures[3].type=="switch" and home.fixtures[4].room=="hall","Original save keys must remain stable")
		var saved:Dictionary={"1":true,"2":true,"3":true,"4":2}
		scenery.life.home_changes[str(slot)]=saved
		home.refresh()
		check(home.fixtures[1].target and home.fixtures[2].target and home.light.visible and home.fixtures[4].setting==2,"Saved fixture settings must win")
	print("HOME_OPENING_FAILURES ",failures)
	quit(1 if failures else 0)
