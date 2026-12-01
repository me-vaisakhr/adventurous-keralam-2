extends SceneTree
var game
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func key(code:Key)->void:
 var event=InputEventKey.new();event.keycode=code;event.physical_keycode=code;event.pressed=true;game._input(event)
 event.pressed=false;game._input(event)
func _initialize()->void:call_deferred('run')
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 var end=Time.get_ticks_msec()+25000
 while not game.adventure_ready and Time.get_ticks_msec()<end:await process_frame
 if not game.adventure_ready:game.finish(1);return
 key(KEY_M)
 check(game.adventure_hud.is_map_open(),'M opens the actual route map')
 var yaw=game.camera_rig.yaw;var mouse=InputEventMouseMotion.new();mouse.relative=Vector2(80,20);Input.mouse_mode=Input.MOUSE_MODE_CAPTURED;game._input(mouse)
 check(is_equal_approx(game.camera_rig.yaw,yaw),'map pointer movement cannot orbit the gameplay camera')
 game.adventure_hud._map_close.pressed.emit()
 check(not game.adventure_hud.is_map_open(),'route Close button closes the map')
 if DisplayServer.get_name()!='headless':check(Input.mouse_mode==Input.MOUSE_MODE_CAPTURED,'route Close button returns pointer ownership to gameplay')
 key(KEY_TAB);key(KEY_M);key(KEY_TAB)
 check(not game.menu_open and not game.adventure_hud.is_map_open(),'Tab M Tab cannot trap the player in a captured map')
 game.set_menu(false);game.adventure_hud.close_map()
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2);game.request_action('enter')
 var mode=game.drive_mode;key(KEY_Q)
 check(game.gear=='N'and game.drive_mode==mode,'Q during entry cannot select reverse or change gearbox mode')
 game.director.reset();game.finish(0 if failures.is_empty()else 1)
