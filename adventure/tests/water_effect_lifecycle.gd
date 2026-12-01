extends SceneTree

class Interior extends "res://scripts/scenery.gd":
	func _ready()->void:pass
	func _process(_dt:float)->void:pass

var failed:=false
func check(ok:bool,label:String)->void:
	print("PASS " if ok else "FAIL ",label)
	if not ok:failed=true
func _initialize()->void:call_deferred("run")
func run()->void:
	preload("res://scripts/terrain_chunks.gd").enabled=true
	var scene:=Interior.new();root.add_child(scene)
	scene.make_home(0,Vector3.ZERO)
	var home=scene.homes[0]
	var tools=home.toolshed
	if not tools.has_method("finish_well"):
		check(false,"Well supports pilot cancel and skip");quit(1);return
	var bucket=tools.moving.well
	var owner=bucket.get_parent()
	var start=bucket.position
	var initial:float=tools.pot_level
	tools.use(home,"well");tools.well_frame(1.8)
	tools.finish_well(false)
	check(tools.pot_level==initial and not tools.busy.get("well",false),"Before-pour interruption leaves water unchanged")
	tools.use(home,"well");tools.well_frame(3.65)
	var data:Dictionary=preload("res://adventure/well_motion.gd").pour_sample(tools)
	check(data.lip.distance_to(bucket.to_global(Vector3(.16,.26,0)))<.001 and data.fill>0. and data.tilt>.9,"Sampled volume, tilt and lip match the live bucket")
	tools.well_frame(3.65)
	check(tools.water_fx.started==1,"Replayed pour phase emits just one burst")
	check(tools.pour_audio_at.distance_to(data.impact)<.06,"Pour sound starts at the receiving water")
	tools.finish_well(true)
	check(is_equal_approx(tools.pot_level,minf(1.,initial+tools.BUCKET_SHARE)),"Skipping mid-pour commits exactly one bucket")
	check(bucket.get_parent()==owner and bucket.position.distance_to(start)<.001 and tools.water_fx.live_count()==0,"Skip returns bucket and stops emission")
	tools.finish_well(true)
	check(is_equal_approx(float(home.settings().well_pot_level),tools.pot_level),"Returning after completion cannot add another bucket")
	var before:int=tools.water_fx.started
	for id in [15,15,14,16]:tools.water_fx.burst("wet-tyre","FL",id,Transform3D.IDENTITY,1.)
	check(tools.water_fx.started-before==2,"Repeated and out-of-order tyre events cannot emit twice")
	tools.water_fx.stop_all()
	quit(1 if failed else 0)
