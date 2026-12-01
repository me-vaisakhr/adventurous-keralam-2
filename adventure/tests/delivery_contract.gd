extends SceneTree
class SavedGame:
 extends 'res://adventure/game.gd'
 var saved_path=''
 func simulation_save_path()->String:return saved_path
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
 for job in ['available','loaded']:
  var path='/tmp/monsoon-delivery-'+str(OS.get_process_id())+'-'+job+'.json';var file=FileAccess.open(path,FileAccess.WRITE)
  file.store_string(JSON.stringify({'version':1,'cash':180,'job':job,'jeep':{'x':-25 if job=='available'else 70,'z':0,'heading':0,'fuel':30,'charge':55,'wear':0,'odometer':0}}));file.close()
  var game=SavedGame.new();game.saved_path=path;root.add_child(game)
  if not await wait_for(func():return game.adventure_ready,25):check(false,'delivery scenario becomes ready');game.finish(1);return
  await wait_for(func():return game.state.rearCurtainRolled,2)
  game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y)
  var closed=game.director.actions().filter(func(a):return a.id=='job')
  check(closed.size()==1 and not closed[0].enabled,'loading/unloading requires an open rear gate')
  game.request_action('tailgate');await wait_for(func():return game.policy.is_on_foot(),4)
  game.request_action('job');await create_timer(.35).timeout
  game.director.cancel_service();await process_frame
  check(not game.cargo_animating and game.cargo_model.visible==(job=='loaded') and game.cargo_model.position.distance_to(Vector3(0,.875,1.44))<.01,'cancelling a tea action restores the actual cargo without a phantom sack')
  check(game.state.job==job,'cancelling before the lift commits cannot change the delivery')
  game.request_action('job');await create_timer(.35).timeout;game.director.reset();await process_frame
  check(not game.cargo_animating and game.cargo_model.visible==(job=='loaded'),'resetting during a tea action restores the actual cargo')
  game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y)
  game.request_action('job')
  var expected='loaded'if job=='available'else 'delivered'
  check(await wait_for(func():return game.state.job==expected and game.policy.is_on_foot(),5),'real tea '+('loading'if job=='available'else 'delivery')+' completes through the character action')
  check(game.cargo_model.visible==(expected=='loaded'),'visible rear cargo matches the mechanical load')
  if expected=='loaded':check(game.state.jeep.cargo.get('tea-sack',0)==1 and game.waypoint.x==70,'loaded mass and delivery waypoint stay synchronized')
  else:check(game.state.cash==300 and game.state.jeep.cargo.is_empty(),'unloading removes cargo and earns the actual reward')
  game.send_message({'type':'shutdown'});game.queue_free();await process_frame;await create_timer(.2).timeout
 print('ADVENTURE_DELIVERY_FAILURES ',failures);quit(0 if failures.is_empty()else 1)
