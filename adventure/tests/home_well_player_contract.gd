extends SceneTree

class Interior extends "res://scripts/scenery.gd":
	func _ready()->void: pass
	func _process(_dt:float)->void: pass

var failed:=false

func check(ok:bool,detail:String)->void:
	if not ok:
		push_error(detail)
		failed=true

func _initialize()->void:call_deferred("run")

func run()->void:
	var scene:=Interior.new()
	root.add_child(scene)
	scene.make_home(0,Vector3.ZERO)
	var home=scene.homes[0]
	var well=home.toolshed
	var walker=preload("res://adventure/walker.gd").new()
	root.add_child(walker)
	walker.set_physics_process(false)
	for meera in [false,true]:
		walker.visual.select_meera(meera)
		if meera:walker.visual.fit_profile([27,61,154,100,1,0])
		walker.settle(well.points.well+Vector3(1,0,.7),0)
		check(not home.use_fixture("home-0-well",walker.position,walker).is_empty(),"Start from the well option")
		check(walker.locked,"Reserve the walker while hauling")
		var pull_high:=-INF
		var pull_low:=INF
		var pour_samples:=0
		var peak_miss:=0.
		var frames:=0
		while well.busy.get("well",false) and frames<1800:
			await process_frame
			frames+=1
			walker.animate(1./60)
			for grip in walker.visual.interaction_contacts:
				if grip.weight<.98:continue
				peak_miss=maxf(peak_miss,grip.error)
				if grip.side!="r":continue
				var finger:Vector3=walker.visual.world_point("middle_02_r")
				if well.well_phase>1.4 and well.well_phase<2.25:
					pull_high=maxf(pull_high,finger.y)
					pull_low=minf(pull_low,finger.y)
				if well.well_phase>3.3 and well.well_phase<4.4:
					check(finger.distance_to(well.rope_end)<.025,"Hold the tipping bucket by its bail")
					pour_samples+=1
		walker.animate(.016)
		check(pull_high-pull_low>.30 and peak_miss<.025,"Haul the rope through a full stroke with reachable hand targets")
		check(pour_samples>0 and not walker.locked,"Finish pouring and release the walker")
		print("well player meera=",meera," haul=",pull_high-pull_low," peak grip error=",peak_miss," released=",not walker.locked)
	quit(1 if failed else 0)
