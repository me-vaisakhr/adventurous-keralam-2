extends 'res://adventure/tests/playthrough.gd'
## Native controller review. Positions are staged at action stances; the actual
## entry, service, steering, pedal and exit controllers perform every action.
const OUTPUT='res://adventure/review/interaction-v3/'
class ReviewCamera extends 'res://adventure/camera_rig.gd':
 var review
 func update(game,dt:float)->void:
  if review.interior:super.update(game,dt)
  else:review.place_camera()
var seat='driver'
var view='boarding'
var side=1.0
var interior=false
var failures:Array[String]=[]
func place_camera()->void:
 if game==null or not game.adventure_ready:return
 var body:Node3D=game.jeep.nodes.body
 var at=Vector3(side*3.7,1.45,.90);var target=Vector3(side*.48,1.08,.18)
 if view=='canvas':at=Vector3(side*3.5,1.65,2.85);target=Vector3(side*.50,1.30,1.25)
 if view=='rear':at=Vector3(2.4,1.65,4.4);target=Vector3(0,1.2,1.5)
 game.camera.cull_mask=5;game.camera.fov=48
 game.camera.global_position=body.to_global(at);game.camera.look_at(body.to_global(target))
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png(OUTPUT+label+'.png')
 print('INTERACTION_V3_SHOT ',label)
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func service(id:String)->void:
 game.request_action(id)
 check(game.policy.mode==game.policy.Mode.SERVICE,id+' accepted')
 check(await wait_for(func():return game.policy.is_on_foot(),10),id+' finishes')
func board(id:String)->void:
 seat=id;side=-1.0 if id in ['passenger','rear-left']else 1.0;view='rear'if id.begins_with('rear-')else 'boarding'
 var action={'driver':'enter','passenger':'enter-passenger','rear-left':'enter-rear-left','rear-right':'enter-rear-right'}[id]
 game.walker.settle(game.director.stance(action),game.jeep.rotation.y);stage('Enter '+id+' using actual boarding timeline');game.request_action(action)
 if not id.begins_with('rear-'):
  for milestone in [[.40,'upright-on-peg'],[.65,'blue-inside-red-on-peg'],[.94,'red-enters-last']]:
   var progress=float(milestone[0]);var label=String(milestone[1])
   check(await wait_for(func():return float(game.director.boarding_sample.get('progress',0))>=progress,7),id+' reaches '+label)
   stage(id+' '+label);await shot(id+'-entry-'+label)
 else:await create_timer(2.4).timeout;await shot(id+'-entry-one-leg-supported')
 check(await wait_for(func():return game.policy.is_seated(),7),id+' entry finishes')
 await create_timer(.35).timeout;await shot(id+'-seated')
func leave()->void:
 stage('Exit '+seat+' using actual reverse timeline');game.request_action('exit')
 if not seat.begins_with('rear-'):
  for milestone in [[.85,'red-out-first'],[.62,'blue-follows'],[.40,'upright-on-peg']]:
   var progress=float(milestone[0]);var label=String(milestone[1])
   check(await wait_for(func():return not game.director.boarding_sample.is_empty()and float(game.director.boarding_sample.get('progress',1))<=progress,7),seat+' reaches exit '+label)
   stage(seat+' exit '+label);await shot(seat+'-exit-'+label)
 else:await create_timer(2.1).timeout;await shot(seat+'-exit')
 check(await wait_for(func():return game.policy.is_on_foot(),7),seat+' exit finishes')
func run()->void:
 if DisplayServer.get_name()=='headless':push_error('Use the actual native renderer.');quit(1);return
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 if game.person.supported_cloth.profiles.size()<6:push_error('Supported cloth assets missing.');game.finish(1);return
 game.set_process_input(false);game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 game.camera_rig=ReviewCamera.new();game.camera_rig.review=self
 DirAccess.make_dir_recursive_absolute(directory);DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUTPUT))
 AudioServer.add_bus_effect(0,audio);audio.set_recording_active(true)
 RenderingServer.frame_post_draw.connect(capture_frame);started=Time.get_ticks_usec();recording=true
 for flank in [1.0,-1.0]:
  side=flank;view='canvas'
  var stance=game.jeep.nodes.body.to_global(Vector3(side*1.18,0,1.20));stance.y=game.walker.global_position.y
  game.walker.settle(stance,game.jeep.rotation.y-side*PI/2)
  for repeat in range(2):
   stage(('Right'if side>0 else 'Left')+' side padutha '+('lower'if repeat==0 else 'roll'))
   game.request_action('curtains');check(game.policy.mode==game.policy.Mode.SERVICE,'side padutha accepted')
   await wait_for(func():return game.director.service_started,3);await create_timer(2.4).timeout
   await shot(('right'if side>0 else 'left')+'-canvas-'+str(repeat))
   check(await wait_for(func():return game.policy.is_on_foot(),8),'side padutha finishes')
 view='rear';game.walker.settle(game.director.stance('rear-curtain'),game.jeep.rotation.y)
 for repeat in range(2):
  stage('Rear padutha '+('lower'if repeat==0 else 'roll'));await service('rear-curtain');await shot('rear-canvas-'+str(repeat))
 await board('driver')
 interior=true;game.camera_rig.vehicle_view=1;game.camera_rig.interior_yaw=0;game.camera_rig.interior_pitch=-.65
 stage('Interior neutral, pedals, ignition and steering')
 await create_timer(.4).timeout;await shot('driver-interior-neutral')
 game.request_action('start-stop');await create_timer(.8).timeout;await shot('driver-interior-glow')
 check(await wait_for(func():return game.state.jeep.engine=='running',18),'diesel starts with feedback')
 game.held_keys[KEY_S]=true;await create_timer(.6).timeout;await shot('driver-interior-brake');game.held_keys.clear()
 for key in [KEY_A,KEY_D]:
  game.held_keys[key]=true;await create_timer(.9).timeout;await shot('driver-interior-'+('left'if key==KEY_A else 'right'));game.held_keys.clear()
 game.request_action('start-stop');await create_timer(.6).timeout;interior=false;await leave()
 await board('passenger');await leave()
 view='rear';game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y)
 if not game.state.tailgate:await service('tailgate')
 for id in ['rear-left','rear-right']:await board(id);await leave()
 recording=false;audio.set_recording_active(false);var audio_path=directory+'/audio.wav';audio.get_recording().save_to_wav(audio_path)
 var result={'directory':directory,'audio':audio_path,'frames':frames,'stages':stages,'failures':failures,'duration':(Time.get_ticks_usec()-started)/1000000.0,'capture':'Native Forward+ controller timelines. Actor staged at each action stance; no live-input traversal claim.'}
 var file=FileAccess.open(OUTPUT+'playthrough-frames.json',FileAccess.WRITE);file.store_string(JSON.stringify(result,'  '));file.close()
 print('INTERACTION_V3_PLAYTHROUGH_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
