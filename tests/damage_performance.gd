extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate();root.add_child(scene)
 var deadline=Time.get_ticks_msec()+20000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 scene.set_process(false)
 # Warm rendering and mirror pipelines before measuring an impact.
 for i in range(90):await process_frame
 var baseline_max:=0.0;var tick=Time.get_ticks_usec()
 for i in range(30):
  await process_frame
  var now=Time.get_ticks_usec();baseline_max=maxf(baseline_max,(now-tick)/1000.0);tick=now
 print('BASELINE_MAX_FRAME_MS ',baseline_max)
 var frame=scene.state.duplicate(true)
 frame.jeep.body.dents=[{'along':1.77,'across':-.53,'height':.7,'radius':.6,'depth':.2}]
 frame.jeep.broken=['headlamp-left','indicator-front-left','wheel-FL']
 frame.jeep.body.glass.windscreen='broken'
 var began=Time.get_ticks_usec()
 scene.jeep.apply_state(frame,.016,scene.scenery)
 var block_ms:float=(Time.get_ticks_usec()-began)/1000.0
 var damage=scene.jeep.get_node('VehicleDamage')
 var max_frame_ms:=0.0;var last=Time.get_ticks_usec();var frames:=0
 var compute_deadline=last+15000000
 while damage.is_busy() and Time.get_ticks_usec()<compute_deadline:
  await process_frame
  var now=Time.get_ticks_usec();max_frame_ms=maxf(max_frame_ms,(now-last)/1000.0);last=now;frames+=1
 print('DAMAGE_PERFORMANCE block_ms=',block_ms,' upload_ms=',damage.max_upload_ms,' frames=',frames,' max_frame_ms=',max_frame_ms,' dent=',damage.max_displacement)
 var passed:bool=block_ms<20 and damage.max_upload_ms<20 and max_frame_ms<maxf(40,baseline_max*1.5) and frames>1 and not damage.is_busy() and damage.max_displacement>.1
 # A repair must supersede a running damage job rather than applying stale damage later.
 frame.jeep.body.dents[0].depth=.25
 scene.jeep.apply_state(frame,.016,scene.scenery)
 await process_frame
 frame.jeep.body.dents=[];scene.jeep.apply_state(frame,.016,scene.scenery)
 while damage.is_busy():await process_frame
 passed=passed and damage.max_displacement==0
 print('DAMAGE_PERFORMANCE_PASS ',passed)
 scene.finish(0 if passed else 1)
