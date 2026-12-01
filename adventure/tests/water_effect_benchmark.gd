extends SceneTree

var samples:Array[float]=[]
var submits:Array[float]=[]
var legacy:bool
var fx
var output:String
var places:Array[Vector3]=[Vector3(-.65,0,-1.1557),Vector3(.65,0,-1.1557),Vector3(-.65,0,1.1557),Vector3(.65,0,1.1557)]
func summary(values:Array[float])->Dictionary:
	values.sort()
	return {"p50":values[ceili(values.size()*.5)-1],"p95":values[ceili(values.size()*.95)-1],"p99":values[ceili(values.size()*.99)-1],"max":values[-1]}

func _initialize()->void:call_deferred("run")
func run()->void:
	preload("res://scripts/terrain_chunks.gd").enabled=true
	legacy="--legacy-water-fx" in OS.get_cmdline_user_args()
	output=OS.get_environment("AK_WATER_OUTPUT")
	var camera:=Camera3D.new();root.add_child(camera);camera.position=Vector3(2.85,1.9,3.4);camera.look_at(Vector3(0,.22,0))
	var ground:=MeshInstance3D.new();var plane:=PlaneMesh.new();plane.size=Vector2(8,8)
	var mat:=StandardMaterial3D.new();mat.albedo_color=Color("#484f47");plane.material=mat;ground.mesh=plane;root.add_child(ground)
	var sun:=DirectionalLight3D.new();root.add_child(sun);sun.rotation_degrees=Vector3(-50,30,0)
	fx=preload("res://adventure/tyre_ground_fx.gd").new();root.add_child(fx)
	for i in 30:await RenderingServer.frame_post_draw
	var warmup_ms:=0.
	if "--prewarm" in OS.get_cmdline_user_args():
		var warmstart:=Time.get_ticks_usec()
		for kind in ["bucket-spill","wet-tyre"]:
			fx.water_fx.burst(kind,"prime/"+kind,0,Transform3D(Basis.IDENTITY,places[0]),.5)
		for i in 8:await RenderingServer.frame_post_draw
		fx.water_fx.stop_all()
		warmup_ms=(Time.get_ticks_usec()-warmstart)/1000.
	var last:=Time.get_ticks_usec()
	var start:=last
	var previous_frame:=1./60.
	var cold_submit:=0.
	var first_frames:Array[float]=[]
	var age:=0.
	var next_burst:=0.
	var generation:=0
	var screenshot_done:=false
	while age<5.:
		var start_submit:=Time.get_ticks_usec()
		if age>=next_burst:
			for i in 4:
				var side:=Vector3.RIGHT if i%2 else Vector3.LEFT
				var jet:Vector3=(side*.65-Vector3.FORWARD*.88).normalized()
				var axes:=Basis(Vector3.UP.cross(jet).normalized(),Vector3.UP,jet)
				if not fx.water_fx.burst("wet-tyre",str(i),generation,Transform3D(axes,places[i]),.9):
					fx.throw_fan(places[i],side,Vector3.FORWARD,5.,true,generation==0)
			generation+=1;next_burst+=.125
			var cost:float=(Time.get_ticks_usec()-start_submit)/1000.
			if generation==1:cold_submit=cost
			else:submits.append(cost)
		fx.advance_spray(previous_frame,Vector3.ZERO)
		await RenderingServer.frame_post_draw
		var now:=Time.get_ticks_usec()
		var frame:float=(now-last)/1000.
		previous_frame=frame/1000.
		if first_frames.size()<4:first_frames.append(frame)
		elif age>.5:samples.append(frame)
		if age>.85 and not screenshot_done:
			root.get_texture().get_image().save_png(output.path_join("wheel-"+("legacy" if legacy else "effekseer")+".png"))
			screenshot_done=true
			now=Time.get_ticks_usec()
		last=now;age=(now-start)/1000000.
	var native_count:int=fx.water_fx.started
	var report:={"mode":"legacy" if legacy else ("primed" if warmup_ms>0. else "effekseer"),"primingEightFramesMs":warmup_ms,"renderer":RenderingServer.get_current_rendering_method(),"viewport":str(root.size),"coldFourWheelSubmitMs":cold_submit,"firstFourFrameMs":first_frames,"warmFrameMs":summary(samples),"warmFourWheelSubmitMs":summary(submits),"activeEmitters":fx.water_fx.live_count(),"nativeBursts":native_count,"groups":generation}
	var file:=FileAccess.open(output.path_join(report.mode+".json"),FileAccess.WRITE);file.store_string(JSON.stringify(report,"  "));file.close()
	print("WATER_FX_BENCH ",JSON.stringify(report))
	quit(0 if legacy or native_count>=4 else 1)
