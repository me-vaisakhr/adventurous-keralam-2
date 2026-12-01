extends SceneTree
class SavedGame:
 extends 'res://adventure/game.gd'
 var saved_path=''
 func simulation_save_path()->String:return saved_path
var game
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func key(code:Key,pressed:bool)->void:
 var e=InputEventKey.new();e.keycode=code;e.physical_keycode=code;e.pressed=pressed;Input.parse_input_event(e)
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func run()->void:
 var file='/tmp/monsoon-loaded-'+str(OS.get_process_id())+'.json'
 var handle=FileAccess.open(file,FileAccess.WRITE)
 handle.store_string(JSON.stringify({'version':1,'cash':180,'job':'loaded','jeep':{'x':0,'z':0,'heading':0,'fuel':30,'charge':55,'wear':0,'odometer':100}}));handle.close()
 game=SavedGame.new();game.saved_path=file;root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):check(false,'restored adventure becomes ready');game.finish(1);return
 check(game.state.job=='loaded'and game.waypoint.distance_to(Vector3(70,0,0))<.1,'restored loaded cargo points to delivery, not pickup')
 game.send_message({'type':'action','action':'bonnet'});game.send_message({'type':'action','action':'tailgate'})
 await wait_for(func():return game.state.bonnet and game.state.tailgate,2)
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2);game.request_action('enter')
 await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,5)
 game.handbrake=false;key(KEY_W,true);await create_timer(.8).timeout;key(KEY_W,false)
 check(float(game.state.controls.throttle)<.001 and game.state.controls.gear=='N','open bonnet/tailgate inhibit real drive controls')
 check('open'in String(game.ui_snapshot().notice).to_lower(),'drive interlock is visible to the player')
 var gate=game.state.tailgate;var hubs=game.state.jeep.hubs;var cap=game.state.fuelCap
 for code in [KEY_G,KEY_Y,KEY_O,KEY_P]:key(code,true);await process_frame;key(code,false)
 await create_timer(.25).timeout
 check(game.state.tailgate==gate and game.state.jeep.hubs==hubs and game.state.fuelCap==cap,'seated shortcuts cannot remotely service exterior parts')
 game.camera_rig.vehicle_view=1;await create_timer(.2).timeout
 var projected=game.camera.unproject_position(game.jeep.nodes.steering_wheel.global_position);var extent=root.get_visible_rect().size
 print('INTERIOR_WHEEL_SCREEN ',projected,' viewport ',extent)
 check(projected.y>extent.y*.35 and projected.y<extent.y*.84,'interior camera includes the wheel and driver hands')
 var engine=game.state.jeep.engine;game.state.jeep.engine='seized';game.request_action('start-stop')
 check(not game.auto_start and('seized'in String(game.ui_snapshot().notice).to_lower()or 'recover'in String(game.ui_snapshot().notice).to_lower()),'failed ignition retains its real recovery explanation')
 game.state.jeep.engine=engine
 game.feedback_until=game.elapsed-.1
 game.send_message({'type':'action','action':'job'})
 await create_timer(.4).timeout
 check(String(game.ui_snapshot().notice)==String(game.state.notice),'simulator rejections remain visible after local feedback expires')
 print('ADVENTURE_SAFETY_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
