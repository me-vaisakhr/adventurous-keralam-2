extends SceneTree
const World=preload("res://scripts/test_world.gd")
const Water=preload("res://scripts/water_depth.gd")

func _initialize()->void:call_deferred("verify")

func verify()->void:
	World.Chunks.enabled=true
	Water.active=true
	var extension=preload("res://adventure/world_extension.gd").new()
	root.add_child(extension)
	extension._collision_root=Node3D.new()
	extension.add_child(extension._collision_root)
	extension._build_terrain()
	var walker=preload("res://adventure/walker.gd").new()
	root.add_child(walker)
	var audio=preload("res://adventure/world_audio.gd").new()
	audio.roads=World.config().roads
	var failed:=false
	for trial in [["seam",Vector2(17,324),Vector2(0,1)],["ditch",Vector2(21,345),Vector2(1,0)]]:
		var start:Vector2=trial[1]
		walker.position=Vector3(start.x,World.height_at(start.x,start.y)+.04,start.y)
		walker.velocity=Vector3.ZERO
		walker.set_controls(Vector2.ZERO,0,false)
		for i in 10:await physics_frame
		walker.set_controls(trial[2],0,false)
		var gaps:=0
		var deepest:=0.
		var mud_steps:=0
		for i in 180:
			await physics_frame
			var at:Vector3=walker.global_position
			if not walker.is_on_floor():gaps+=1
			var material:=World.Chunks.material_at(at.x,at.z)
			if material=="mud":
				mud_steps+=1
				if audio._surface(at,false)!=2 or Water.immersed_depth(at.x,at.z)>0:failed=true
			if material=="laterite" and audio._surface(at,false)!=1:failed=true
			deepest=maxf(deepest,absf(at.y-World.height_at(at.x,at.z)))
		print("ESTATE_WALK ",trial[0]," end=",walker.global_position," airborne_ticks=",gaps," max_floor_offset_m=",deepest," mud_ticks=",mud_steps)
		if gaps>0 or deepest>.07:failed=true
		if trial[0]=="seam" and walker.position.z<=326:failed=true
		if trial[0]=="ditch" and mud_steps==0:failed=true
	audio.free()
	quit(int(failed))
