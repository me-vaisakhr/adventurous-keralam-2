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
	var interior:=Interior.new()
	root.add_child(interior)
	var walker=preload("res://adventure/walker.gd").new()
	root.add_child(walker)
	for slot in 6:
		interior.make_home(slot,Vector3(slot*25.,0,0))
		var home=interior.homes[slot]
		walker.visual.select_meera(slot%2==1)
		if home.get("furniture")==null:
			check(false,"Home needs usable bed, chair and table")
			break
		for item in ["bed","chair","table"]:
			var entry:Dictionary=home.furniture[item]
			var approach:Vector3=entry.approach
			walker.settle(approach,.3)
			var id:="home-%d-%s"%[slot,item]
			var choices:Array=home.options(approach)
			check(not choices.is_empty() and choices[0].id==id,"Expected nearest interaction "+id)
			check(not home.options(approach+Vector3.UP*2.2).any(func(row):return row.id==id),"Floor isolation "+id)
			check(home.use_fixture(id,approach,walker)!="","Action should succeed "+id)
			if item=="table":
				check(home.place_setting.visible and home.settings().get("table_set",false),"Set table visibly and persist")
				home.use_fixture(id,approach,walker)
				check(not home.place_setting.visible,"Clear table")
			else:
				walker.animate(.4)
				check(walker.locked and walker.resting_on==item,"Rest on "+item)
				if item=="chair":
					check(walker.visual.motion=="Chair","Use seated pose")
					check(absf(walker.visual.world_point("ball_r").y-approach.y)<.03,"Toes meet floor")
					check(walker.visual.world_point("pelvis").distance_to(entry.anchor+Vector3.UP*.105)<.04,"Hips contact seat")
				else:
					var axis:Vector3=walker.visual.world_point("head")-walker.visual.world_point("foot_r")
					check(absf(axis.y)<.35 and axis.z< -1.,"Lie lengthwise on mattress")
				walker.leave_furniture()
				check(not walker.locked and walker.position.distance_to(approach)<.01,"Stand beside "+item)
	print("HOME_FURNITURE_FAILURES ",failures)
	quit(1 if failures else 0)
