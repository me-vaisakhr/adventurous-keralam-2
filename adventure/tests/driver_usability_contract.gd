extends SceneTree
var game
var failures:Array[String]=[]
func check(ok:bool,label:String)->void:
 print(('PASS 'if ok else 'FAIL ')+label)
 if not ok:failures.append(label)
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func key(code:Key,pressed:bool)->void:
 var event=InputEventKey.new();event.keycode=code;event.physical_keycode=code;event.pressed=pressed;game._input(event)
func choose_nearby(id:String)->void:
 var rows=game.director.actions()
 for index in range(rows.size()):
  if rows[index].id==id:game.director.selected=index;return
func button(node:Node,id:String)->Button:
 for child in node.get_children():
  if child is Button and child.get_meta('action_id','')==id:return child
  var found=button(child,id)
  if found:return found
 return null
func click(id:String)->void:
 var target=button(game.adventure_hud,id)
 if not target:check(false,'dashboard button exists: '+id);return
 await process_frame
 for pressed in [true,false]:
  var event=InputEventMouseButton.new();event.position=target.get_global_rect().get_center();event.global_position=event.position
  event.button_index=MOUSE_BUTTON_LEFT;event.button_mask=MOUSE_BUTTON_MASK_LEFT if pressed else 0;event.pressed=pressed
  root.push_input(event,true);await process_frame
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 check(game.drive_mode=='automatic','automatic transmission is the default')
 for id in ['bonnet','door-right']:
  game.walker.settle(game.director.stance(id),game.jeep.rotation.y);choose_nearby(id);await process_frame;await process_frame
  var highlight=game.get('part_highlight')
  check(highlight!=null and highlight.selected_roots.size()==1 and String(highlight.selected_roots[0].name)==('door_right'if id=='door-right'else id),'context selects only the actual '+id+' mesh')
 check(not game.interaction_marker.visible,'the old floating circle is replaced by part highlighting')
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y);game.request_action('enter')
 check(await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,7),'driver can board before operating the dashboard')
 check(not String(game.ui_snapshot().get('drive_hint','')).is_empty(),'persistent driving guidance reaches the actual HUD snapshot')
 key(KEY_ALT,true)
 check(game.get('dashboard_pointer')==true,'Alt temporarily releases pointer ownership for dashboard buttons')
 var yaw=game.camera_rig.yaw;var mouse=InputEventMouseMotion.new();mouse.relative=Vector2(75,10);game._input(mouse)
 check(is_equal_approx(game.camera_rig.yaw,yaw),'dashboard pointer cannot orbit the camera')
 await click('range-reverse');check(game.drive_range=='R','actual reverse button selects R')
 await click('range-drive');check(game.drive_range=='D','actual drive button returns to D')
 key(KEY_ALT,false)
 game.request_action('transfer-4H');await create_timer(.25).timeout
 check(game.state.jeep.transfer=='2H'and 'hub'in game.local_feedback.to_lower(),'4H requires the real front hubs to be locked')
 game.request_action('start-stop')
 check(await wait_for(func():return game.ui_snapshot().get('ignition_stage','')in ['glow','cranking'],2),'live ignition progress is visible immediately')
 check(not String(game.ui_snapshot().get('ignition_message','')).is_empty(),'heating or cranking has a persistent explanation')
 check(await wait_for(func():return game.state.jeep.engine=='running',20),'assisted preheat and crank start the real diesel')
 await process_frame
 check(game.ui_snapshot().get('ignition_stage','')=='running','running confirmation follows actual engine state')
 check('warming'not in String(game.ui_snapshot().notice).to_lower()and 'heating'not in String(game.ui_snapshot().notice).to_lower(),'running state does not retain a stale preheat notification')
 game.request_action('range-reverse');game.handbrake=false;game.held_keys[KEY_W]=true
 await create_timer(1.6).timeout;game.held_keys.clear()
 print('REVERSE_TELEMETRY ',{'speed':game.state.jeep.speed,'gear':game.gear,'range':game.drive_range,'inputs':game.state.controls,'auto_start':game.auto_start,'focused':game.focused,'pointer':game.dashboard_pointer})
 check(float(game.state.jeep.speed)<-.05,'W actually backs the jeep up in R')
 game.request_action('range-drive');check(game.drive_range=='R','forward selection is refused until reverse motion has stopped')
 game.request_action('range-neutral');game.request_action('range-drive')
 check(game.drive_range=='N','passing through neutral cannot bypass the reverse-motion direction guard')
 key(KEY_1,true);key(KEY_1,false)
 check(game.drive_mode=='automatic'and game.gear!='1','manual number keys cannot select forward torque while reversing')
 game.held_keys[KEY_S]=true;await wait_for(func():return absf(float(game.state.jeep.speed))<.15,5);game.held_keys.clear();game.handbrake=true
 game.request_action('range-drive');check(game.drive_range=='D','stopped jeep can return to D with clear guidance')
 key(KEY_2,true);key(KEY_2,false);key(KEY_EQUAL,true);key(KEY_EQUAL,false)
 check(game.drive_mode=='manual'and game.gear=='3'and game.drive_range=='D','manual number and sequential keys keep the visible range synchronized')
 game.request_action('drive-auto')
 game.request_action('exit');await wait_for(func():return game.policy.is_on_foot(),7)
 game.walker.settle(game.director.stance('hubs'),game.jeep.rotation.y);game.request_action('hubs');await wait_for(func():return game.policy.is_on_foot(),7)
 check(game.state.jeep.hubs=='locked','physical hub service prepares four-wheel drive')
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y);game.request_action('enter');await wait_for(func():return game.policy.mode==game.policy.Mode.DRIVING,7)
 game.request_action('transfer-4L');check(await wait_for(func():return game.state.jeep.transfer=='4L',2),'direct 4L button selects the requested range through the real transfer mechanism')
 game.request_action('transfer-2H');check(await wait_for(func():return game.state.jeep.transfer=='2H',2),'direct 2H selection returns to road drive')
 print('DRIVER_USABILITY_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
