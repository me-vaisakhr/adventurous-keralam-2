extends 'res://adventure/tests/playthrough.gd'
const OUTPUT='res://adventure/review/interaction-v2/'
var crank_captured=false
func capture_live_ignition()->void:
 if not recording or crank_captured or not is_instance_valid(game.adventure_hud):return
 if String(game.adventure_hud._engine.text).begins_with('CRANKING'):
  root.get_texture().get_image().save_png(OUTPUT+'hud-cranking.png');crank_captured=true;print('USABILITY_SHOT hud-cranking · actual rendered stage')
func select_nearby(id:String)->void:
 var rows=game.director.actions()
 for index in range(rows.size()):
  if rows[index].id==id:game.director.selected=index;return
func show_side()->void:
 var offset=game.jeep.nodes.body.global_basis*Vector3(3,0,2)
 game.camera_rig.yaw=atan2(offset.x,offset.z);game.camera_rig.pitch=.24;game.camera_rig.distance=4.3;game.camera_rig.look_hold=30
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(OUTPUT+label+'.png')
 print('USABILITY_SHOT ',label)
func service(id:String)->bool:
 game.request_action(id)
 if game.policy.mode!=game.policy.Mode.SERVICE:return false
 return await wait_for(func():return game.policy.is_on_foot(),10)
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Native renderer required for the visual playthrough.');quit(1);return
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 # Reproducible camera review: desktop pointer motion must not redirect the
 # recorded interior view. Gameplay still uses the normal live input path.
 game.set_process_input(false)
 game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 DirAccess.make_dir_recursive_absolute(directory);AudioServer.add_bus_effect(0,audio);audio.set_recording_active(true)
 RenderingServer.frame_post_draw.connect(capture_frame);RenderingServer.frame_post_draw.connect(capture_live_ignition);started=Time.get_ticks_usec();recording=true
 show_side();select_nearby('enter');stage('Actual driver-door highlight');await create_timer(1.1).timeout;await shot('highlight-driver-door')
 stage('Walk to the selected bonnet')
 if not await walk_to(game.director.stance('bonnet')):push_error('Bonnet approach blocked.');game.finish(1);return
 show_side();select_nearby('bonnet');await create_timer(.6).timeout;await shot('highlight-bonnet')
 stage('Unlatch, support and lift the bonnet')
 if not await service('bonnet'):game.finish(1);return
 await shot('service-bonnet-open')
 stage('Support, lower and fasten the bonnet')
 if not await service('bonnet'):game.finish(1);return
 if not await walk_to(game.director.stance('enter')):push_error('Driver approach blocked.');game.finish(1);return
 show_side();select_nearby('enter');stage('Step, turn, sit and pull the inner door rail');game.request_action('enter')
 if not await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,7):game.finish(1);return
 game.camera_rig.vehicle_view=1;game.camera_rig.interior_yaw=0;game.camera_rig.interior_pitch=-.65;game.camera_rig.look_hold=0
 stage('Glow heating with persistent progress');game.request_action('start-stop')
 await create_timer(.8).timeout;await shot('hud-glow')
 if not await wait_for(func():return game.driving_feedback.get('ignition_stage','')=='cranking',14):push_error('No visible cranking stage.');game.finish(1);return
 await process_frame
 if not await wait_for(func():return game.state.jeep.engine=='running'and not game.auto_start,12):game.finish(1);return
 await create_timer(.4).timeout;await shot('hud-running')
 stage('R selected: W backs up, S brakes');game.request_action('range-reverse');game.handbrake=false
 game.camera_rig.vehicle_view=2;show_side();game.held_keys[KEY_W]=true;await create_timer(1.4).timeout;game.held_keys.clear();await shot('hud-reverse')
 game.held_keys[KEY_S]=true;await wait_for(func():return absf(float(game.state.jeep.speed))<.12,5);game.held_keys.clear();game.handbrake=true
 game.request_action('range-drive');stage('D selected: automatic forward drive');game.handbrake=false;game.camera_rig.vehicle_view=0;game.camera_rig.look_hold=0
 game.held_keys[KEY_W]=true;await create_timer(1.7).timeout
 game.camera_rig.vehicle_view=1;stage('Wheel-synchronised push, pull and regrip');game.held_keys[KEY_A]=true;await create_timer(.5).timeout
 game.held_keys.erase(KEY_A);game.held_keys[KEY_D]=true;await create_timer(.5).timeout;game.held_keys.erase(KEY_D);await shot('hud-driving')
 game.held_keys.clear();game.held_keys[KEY_S]=true;await wait_for(func():return absf(float(game.state.jeep.speed))<.12,5);game.held_keys.clear();game.handbrake=true
 game.request_action('start-stop');stage('Park, stop diesel and step out');game.camera_rig.vehicle_view=2;show_side();game.request_action('exit')
 if not await wait_for(func():return game.policy.is_on_foot(),7):game.finish(1);return
 var side=game.jeep.nodes.body.to_global(Vector3(1.42,0,1.42));side.y=game.walker.global_position.y
 if not await walk_to(side):push_error('Side approach blocked.');game.finish(1);return
 if not await walk_to(game.director.stance('tailgate')):push_error('Rear approach blocked.');game.finish(1);return
 show_side();select_nearby('tailgate');stage('Actual tailgate highlight');await create_timer(.6).timeout;await shot('highlight-tailgate')
 stage('Unlatch and follow the tailgate swing')
 if not await service('tailgate'):game.finish(1);return
 stage('Rear padutha unstrap and lower')
 if not await service('rear-curtain'):game.finish(1);return
 stage('Rear padutha roll and secure')
 if not await service('rear-curtain'):game.finish(1);return
 if not await walk_to(game.director.stance('enter-rear-right')):game.finish(1);return
 stage('Board the rear bench through the opened gate');game.request_action('enter-rear-right')
 if not await wait_for(func():return game.policy.mode==game.policy.Mode.RIDING,8):game.finish(1);return
 game.camera_rig.vehicle_view=1;await create_timer(.7).timeout;await shot('rear-passenger-view')
 await create_timer(1.0).timeout;game.camera_rig.vehicle_view=2;show_side();game.request_action('exit')
 if not await wait_for(func():return game.policy.is_on_foot(),7):game.finish(1);return
 stage('Journey map and shared village');game.request_action('map');await create_timer(1.2).timeout;game.adventure_hud.close_map()
 recording=false;audio.set_recording_active(false)
 var audio_path=directory+'/audio.wav';audio.get_recording().save_to_wav(audio_path)
 var result={'directory':directory,'audio':audio_path,'frames':frames,'stages':stages,'duration':(Time.get_ticks_usec()-started)/1000000.0,'capture':'Native Forward+ real-time viewport and audio, live controller input, no teleports'}
 var file=FileAccess.open(OUTPUT+'playthrough-frames.json',FileAccess.WRITE);file.store_string(JSON.stringify(result,'  '));file.close()
 print('USABILITY_PLAYTHROUGH_COMPLETE ',frames.size(),' frames / ',result.duration,' s');game.finish()
