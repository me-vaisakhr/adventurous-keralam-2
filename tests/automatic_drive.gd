extends SceneTree
var scene:Node3D
func _initialize() -> void:call_deferred('run')
func run() -> void:
 scene=(load('res://main.tscn') as PackedScene).instantiate();root.add_child(scene)
 scene.set_process_input(false)
 var deadline=Time.get_ticks_msec()+20000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 scene.focused=true
 scene.cam_mode=2
 scene.begin_start()
 deadline=Time.get_ticks_msec()+16000
 while scene.state.jeep.engine!='running' and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.jeep.engine!='running':push_error('Engine failed to start');scene.finish(1);return
 scene.handbrake=false
 scene.held_keys[KEY_W]=true
 var gears:Array=[];var max_rpm:=0.0;var lower_gear_rpm:=0.0;var max_seat_error:=0.0
 for i in range(300):
  await create_timer(.025).timeout
  var gear:String=scene.state.jeep.gear
  if gear not in gears:
   gears.append(gear);print('AUTO_SHIFT gear=',gear,' rpm=',scene.state.rpm)
  max_rpm=maxf(max_rpm,float(scene.state.rpm))
  if gear!='4':lower_gear_rpm=maxf(lower_gear_rpm,float(scene.state.rpm))
  var eye:Vector3=scene.jeep.to_local(scene.camera.global_position)
  var seat:Vector3=scene.jeep.to_local(scene.jeep.nodes.body.to_global(Vector3(.37,1.60,.30)))
  max_seat_error=maxf(max_seat_error,eye.distance_to(seat))
 scene.held_keys.clear()
 var automatic:bool='2' in gears and lower_gear_rpm<4000 and scene.drive_mode=='automatic'
 var seated:bool=max_seat_error<.25
 scene.shift_gear(-1)
 var manual:bool=scene.drive_mode=='manual'
 print('AUTOMATIC_DRIVE gears=',gears,' max_rpm=',max_rpm,' lower_gear_max_rpm=',lower_gear_rpm,' max_seat_offset=',max_seat_error,' automatic=',automatic,' manual_option=',manual,' seated=',seated,' fps=',Performance.get_monitor(Performance.TIME_FPS))
 scene.finish(0 if automatic and manual and seated else 1)
