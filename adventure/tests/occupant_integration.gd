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
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 if '--meera' in OS.get_cmdline_user_args():
  game.request_action('switch-character')
  check(game.person.playing_meera and game.person.wardrobe.is_visible_in_tree(),'Meera is visible after switching on foot')
  for resident in ['Devika','Leela']:
   check(game.world_extension.get_node(resident).player.is_playing(),resident+' is present and animated')
  var start=game.walker.position
  game.held_keys[KEY_W]=true;await create_timer(.4).timeout;game.held_keys.clear()
  check(game.walker.position.distance_to(start)>.05 and game.person.motion=='Walk','Meera walks with game input')
 for id in ['driver','passenger','rear-left','rear-right']:
  var action={'driver':'enter','passenger':'enter-passenger','rear-left':'enter-rear-left','rear-right':'enter-rear-right'}[id]
  if id.begins_with('rear-')and not game.state.tailgate:
   game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y);game.request_action('tailgate')
   check(await wait_for(func():return game.policy.is_on_foot(),9)and game.state.tailgate,'open tailgate on foot before rear access')
  game.walker.settle(game.director.stance(action),game.jeep.rotation.y)
  check(game.director.actions().any(func(row):return row.id==action and row.enabled),'nearby '+id+' can be selected')
  game.request_action(action)
  check(await wait_for(func():return game.policy.is_seated(),7),'real '+id+' entry completes')
  check(game.policy.seat_id==id and game.person.get_parent()==game.jeep.nodes.body,'occupant is attached to the selected '+id+' seat')
  check(float(game.person.pose_errors.get('hips',INF))<.025,'pelvis rests on '+id+' cushion')
  if id.begins_with('rear-'):check(game.state.tailgate,'rear boarding preserves the independently opened tailgate')
  if id!='driver':
   game.held_keys[KEY_W]=true;game.request_action('start-stop');await create_timer(.25).timeout;game.held_keys.clear()
   check(float(game.state.controls.throttle)<.001 and not game.auto_start,'rider '+id+' cannot drive or turn ignition')
   check(game.director.actions().size()==1 and game.director.actions()[0].id=='exit','rider '+id+' gets seat-safe actions')
  if id=='driver':
   var obstacle=StaticBody3D.new();obstacle.collision_layer=1;obstacle.collision_mask=0;game.add_child(obstacle)
   var shape=CollisionShape3D.new();var box=BoxShape3D.new();box.size=Vector3(.10,.60,.25);shape.shape=box;obstacle.add_child(shape);obstacle.global_position=game.jeep.nodes.body.to_global(Vector3(1.0,1.0,.18))
   await physics_frame;game.request_action('exit')
   check(game.policy.mode==game.policy.Mode.DRIVING,'mid-route world obstruction blocks exit even with a clear landing')
   obstacle.queue_free();await physics_frame;await physics_frame
  game.request_action('exit')
  check(await wait_for(func():return game.policy.is_on_foot(),7),'real '+id+' exit restores walking')
  check(game.person.get_parent()==game.walker,'same character leaves '+id+' seat')
  if id.begins_with('rear-'):check(game.state.tailgate,'rear exit does not reach behind the bench to close the gate')
 if '--meera' in OS.get_cmdline_user_args():
  game.request_action('switch-character')
  check(not game.person.playing_meera and game.person.actor.is_visible_in_tree(),'switching back restores Ravi')
 print('OCCUPANT_INTEGRATION_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
