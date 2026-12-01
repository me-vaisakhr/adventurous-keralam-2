extends SceneTree
# Compare simulation cost with the same population and a repeatable camera approach.
var game
var camera:Camera3D
var center:Vector3
var participants:Array[Node]=[]
var original_modes:Array[int]=[]

func _initialize()->void:
	call_deferred("run")

func run()->void:
	if DisplayServer.get_name()=="headless":
		quit(2)
		return
	game=load("res://adventure/adventure.tscn").instantiate()
	root.add_child(game)
	while not game.adventure_ready: await process_frame
	game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
	game.render_width=960.
	game._fit_render_resolution()
	camera=Camera3D.new()
	game.add_child(camera)
	camera.current=true
	center=game.get_node("GardenFoodweb").patches[0].site.global_position
	game.walker.settle(center+Vector3(0,0,8),0.)
	for system in ["GardenFoodweb","PalmSquirrels","VillageMeadow","WildBirds","CattleInsects"]:
		participants.append(game.get_node(system))
	participants.append_array(game.find_children("HomesteadLivestock","Node3D",true,false))
	for node in participants: original_modes.append(node.process_mode)
	await approach(true,false)
	for enabled:bool in [false,true,true,false]:
		await approach(enabled,true)
	game.finish()

func approach(enabled:bool,record:bool)->void:
	for i in participants.size():
		participants[i].process_mode=original_modes[i] if enabled else Node.PROCESS_MODE_DISABLED
	var frames:=PackedFloat64Array()
	var begin:=Time.get_ticks_usec()
	var previous:=begin
	while Time.get_ticks_usec()-begin<3000000:
		game.frame_sum=0.
		game.frame_count=0
		var t:=clampf((Time.get_ticks_usec()-begin)/3000000.,0.,1.)
		camera.global_position=center+Vector3(2.2,2.1,lerpf(11.,3.2,t))
		camera.look_at(center+Vector3.UP*.5)
		await process_frame
		var now:=Time.get_ticks_usec()
		frames.append((now-previous)/1000.)
		previous=now
	frames.sort()
	if record:
		print("GARDEN_PROFILE ",{"active":enabled,"n":frames.size(),"median_ms":frames[frames.size()/2],"p95_ms":frames[int(frames.size()*.95)],"max_ms":frames[-1],"gpu":RenderingServer.get_video_adapter_name(),"size":root.size})
