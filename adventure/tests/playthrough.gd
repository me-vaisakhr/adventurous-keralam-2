extends SceneTree
# Rendered, real-time review: actual controller input and mechanical bridge.
# Frame timestamps preserve wall-clock timing; recording is not an FPS benchmark.
var game
var recording=false
var last_frame=0
var started=0
var frames:Array=[]
var stages:Array=[]
var directory='/tmp/monsoon-playthrough-'+str(OS.get_process_id())
var audio=AudioEffectRecord.new()
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func stage(label:String)->void:
 stages.append({'label':label,'time':(Time.get_ticks_usec()-started)/1000000.0});print('PLAYTHROUGH_STAGE ',label)
func capture_frame()->void:
 if not recording or Time.get_ticks_usec()-last_frame<64000:return
 var now=Time.get_ticks_usec();var path=directory+'/frame-%05d.jpg'%frames.size()
 root.get_texture().get_image().save_jpg(path,.90)
 frames.append({'file':path,'at':(now-started)/1000000.0});last_frame=now
func walk_to(point:Vector3)->bool:
 var end=Time.get_ticks_msec()+7000
 while Vector2(game.walker.global_position.x-point.x,game.walker.global_position.z-point.z).length()>.20 and Time.get_ticks_msec()<end:
  var d=point-game.walker.global_position;game.camera_rig.yaw=atan2(-d.x,-d.z);game.held_keys[KEY_W]=true
  await process_frame
 game.held_keys.clear()
 return Vector2(game.walker.global_position.x-point.x,game.walker.global_position.z-point.z).length()<.35
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 DirAccess.make_dir_recursive_absolute(directory)
 AudioServer.add_bus_effect(0,audio);audio.set_recording_active(true)
 RenderingServer.frame_post_draw.connect(capture_frame)
 started=Time.get_ticks_usec();recording=true;stage('On foot')
 game.held_keys[KEY_D]=true;await create_timer(.65).timeout;game.held_keys.clear()
 game.held_keys[KEY_A]=true;await create_timer(.65).timeout;game.held_keys.clear();await create_timer(.5).timeout
 stage('Enter the right-hand driver door');game.request_action('enter')
 if not await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,5):game.finish(1);return
 game.camera_rig.vehicle_view=1;stage('Glow plugs and diesel ignition');game.request_action('start-stop')
 if not await wait_for(func():return game.state.jeep.engine=='running',17):game.finish(1);return
 game.handbrake=false;game.camera_rig.vehicle_view=0;game.held_keys[KEY_W]=true;stage('Drive the estate road')
 await create_timer(3).timeout;game.held_keys[KEY_A]=true;await create_timer(.45).timeout;game.held_keys.erase(KEY_A);game.held_keys[KEY_D]=true;await create_timer(.45).timeout;game.held_keys.erase(KEY_D)
 game.camera_rig.vehicle_view=1;stage('Interior steering and pedals');await create_timer(2.2).timeout
 game.held_keys.clear();game.held_keys[KEY_S]=true;await create_timer(2.4).timeout;game.held_keys.clear();game.handbrake=true
 game.camera_rig.vehicle_view=2;game.camera_rig.yaw=-.55;game.camera_rig.pitch=.22;game.camera_rig.look_hold=20
 stage('Park and step out');game.request_action('exit')
 if not await wait_for(func():return game.policy.is_on_foot(),5):game.finish(1);return
 stage('Walk to and open the bonnet')
 if not await walk_to(game.director.stance('bonnet')):push_error('Review route to bonnet blocked.');game.finish(1);return
 game.request_action('bonnet');await create_timer(2.1).timeout
 game.camera_rig.yaw=-.8;game.camera_rig.pitch=.3;game.camera_rig.distance=4.3;await create_timer(1).timeout
 game.request_action('bonnet');await create_timer(2.1).timeout
 var side=game.jeep.nodes.body.to_global(Vector3(1.40,0,1.40));side.y=game.walker.global_position.y
 if not await walk_to(side):push_error('Review route beside jeep blocked.');game.finish(1);return
 if not await walk_to(game.director.stance('tailgate')):push_error('Review route to tailgate blocked.');game.finish(1);return
 stage('Independent tailgate and rear padutha');game.request_action('tailgate');game.camera_rig.yaw=1.05;game.camera_rig.pitch=.24;await create_timer(2.6).timeout
 stage('Estate route map');game.request_action('map');await create_timer(1.8).timeout;game.adventure_hud.close_map()
 stage('Monsoon shower');game.request_action('weather');await create_timer(2.2).timeout
 recording=false;audio.set_recording_active(false)
 var stream=audio.get_recording();var audio_path=directory+'/audio.wav';stream.save_to_wav(audio_path)
 var result={'directory':directory,'audio':audio_path,'frames':frames,'stages':stages,'duration':(Time.get_ticks_usec()-started)/1000000.0,'capture':'native Forward+ real-time frames, no staged teleports'}
 var file=FileAccess.open('res://adventure/review/playthrough-frames.json',FileAccess.WRITE);file.store_string(JSON.stringify(result,'  '));file.close()
 print('PLAYTHROUGH_COMPLETE ',frames.size(),' frames / ',result.duration,' s');game.finish()
