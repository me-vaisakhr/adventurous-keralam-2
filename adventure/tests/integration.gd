extends SceneTree
var game:Node
var failures:Array[String]=[]
func check(value:bool,label:String)->void:
 print(('PASS 'if value else 'FAIL ')+label)
 if not value:failures.append(label)
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var until=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<until:await process_frame
 return bool(test.call())
func key(code:Key,pressed:bool)->void:
 var event=InputEventKey.new();event.keycode=code;event.physical_keycode=code;event.pressed=pressed;Input.parse_input_event(event)
func run()->void:
 check(FileAccess.file_exists('res://adventure/adventure.tscn'),'one shared person/jeep adventure scene exists')
 if not failures.is_empty():quit(1);return
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):check(false,'adventure and local simulation become ready');game.finish(1);return
 game.notification(Node.NOTIFICATION_WM_WINDOW_FOCUS_IN)
 check(game.policy.is_on_foot(),'the scene starts beside the jeep on foot')
 check(game.world_extension.colliders.size()>100,'world props have native pedestrian collision')
 var old=game.walker.global_position;key(KEY_D,true);await create_timer(.7).timeout;key(KEY_D,false)
 check(game.walker.global_position.distance_to(old)>.3,'keyboard movement roams the shared world')
 check(absf(float(game.state.controls.throttle))<.001,'walking W/A/S/D cannot feed vehicle pedals')
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2)
 game.request_action('enter')
 check(await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,5),'entry finishes in the actual driver seat')
 check(game.person.get_parent()==game.jeep.nodes.body,'driver stays attached to the sprung vehicle body')
 check(not game.state.doorRight,'driver door closes after entry')
 check(game.person.pose_errors.get('hips',1)<.03,'driver pelvis rests on the actual seat')
 game.request_action('start-stop')
 check(await wait_for(func():return game.state.jeep.engine=='running',17),'integrated ignition heats and starts the diesel')
 game.handbrake=false;key(KEY_W,true);await create_timer(2.1).timeout
 check(float(game.state.jeep.speed)>.5,'seated keyboard throttle drives the actual mechanical jeep')
 var heading=float(game.state.jeep.heading);key(KEY_A,true);await create_timer(.9).timeout;key(KEY_A,false)
 check(float(game.state.jeep.heading)>heading+.02,'seated steering changes the actual trajectory')
 print('STEERING_CONTACT ',game.person.pose_errors,' steer ',game.state.jeep.steered,' action ',game.hand_action)
 check(game.person.pose_errors.get('right_hand',1)<.035,'driver hand tracks the wheel while steering')
 game.request_action('exit');check(game.policy.mode==game.policy.Mode.DRIVING,'moving exit is safely refused')
 key(KEY_W,false);key(KEY_S,true);await create_timer(2.4).timeout;key(KEY_S,false)
 game.request_action('exit')
 check(await wait_for(func():return game.policy.is_on_foot(),5),'braked driver exits back to walking')
 check(game.person.get_parent()==game.walker,'exiting restores the same visible person')
 check(game.handbrake and game.gear=='N','exit secures parking brake and neutral')
 game.walker.settle(game.director.stance('bonnet'),game.jeep.rotation.y-PI/2);game.request_action('bonnet')
 check(await wait_for(func():return game.state.bonnet,3),'nearby character opens the real bonnet')
 await wait_for(func():return game.policy.is_on_foot(),4)
 check(game.jeep.bonnet>.9,'bonnet animation reaches its hinge stop')
 game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y);game.request_action('tailgate')
 check(await wait_for(func():return game.state.tailgate,3),'nearby character opens the real tailgate')
 await wait_for(func():return game.policy.is_on_foot(),6)
 check(game.jeep.gate>.9,'tailgate and spare animate on their actual hinge')
 check(game.state.rearCurtainRolled,'gate operation does not pull down rear padutha')
 print('ADVENTURE_INTEGRATION_FPS ',Performance.get_monitor(Performance.TIME_FPS))
 print('ADVENTURE_INTEGRATION_FAILURES ',failures)
 game.finish(0 if failures.is_empty()else 1)
