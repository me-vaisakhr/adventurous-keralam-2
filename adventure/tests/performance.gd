extends SceneTree
# Real wall-clock Forward+ measurements. No movie writer or image IO during samples.
var game
var report:Dictionary={}
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var until=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<until:await process_frame
 return bool(test.call())
func sample(label:String,seconds:float=4.0)->void:
 var frames=PackedFloat64Array();var begin=Time.get_ticks_usec();var previous=begin
 while Time.get_ticks_usec()-begin<int(seconds*1000000):
  await process_frame
  var now=Time.get_ticks_usec();frames.append((now-previous)/1000.0);previous=now
 frames.sort()
 report[label]={'frames':frames.size(),'average_fps':snappedf(frames.size()*1000000.0/(previous-begin),.1),'median_frame_ms':snappedf(frames[frames.size()/2],.1),'p95_frame_ms':snappedf(frames[int(frames.size()*.95)],.1),'draw_calls':int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))}
 print('ADVENTURE_NATIVE_PERFORMANCE ',label,' ',report[label])
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Performance review requires the native renderer.');quit(1);return
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 await create_timer(1).timeout
 game.held_keys[KEY_D]=true;await sample('on_foot_walking');game.held_keys.clear()
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2);game.request_action('enter')
 if not await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,7):game.finish(1);return
 game.request_action('start-stop')
 if not await wait_for(func():return game.state.jeep.engine=='running',17):game.finish(1);return
 game.handbrake=false;game.held_keys[KEY_W]=true
 await sample('driving_chase')
 game.camera_rig.vehicle_view=1
 await sample('driving_interior')
 game.held_keys.clear();game.held_keys[KEY_S]=true;await create_timer(2).timeout;game.held_keys.clear();game.handbrake=true
 game.request_action('weather');game.request_action('wiper');game.request_action('lights');await create_timer(.6).timeout
 await sample('rain_interior')
 game.request_action('exit');await wait_for(func():return game.policy.is_on_foot(),5)
 await sample('rain_on_foot')
 report['environment']={'godot':Engine.get_version_info().string,'renderer':'Forward+ / Metal','gpu':RenderingServer.get_video_adapter_name(),'viewport':str(root.size),'sample_seconds':4,'captures_during_measurement':false}
 var file=FileAccess.open('res://adventure/review/performance.json',FileAccess.WRITE);file.store_string(JSON.stringify(report,'  '));file.close()
 print('ADVENTURE_PERFORMANCE_COMPLETE');game.finish()
