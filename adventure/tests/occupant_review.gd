extends SceneTree
class ReviewCamera:
 extends 'res://adventure/camera_rig.gd'
 var owner_review
 func update(game,dt:float)->void:
  if owner_review.override_camera:owner_review.before_draw()
  else:super.update(game,dt)
var game
var review_seat='driver'
var override_camera=true
func _initialize()->void:call_deferred('run')
func before_draw()->void:
 if not override_camera or game==null or not game.adventure_ready:return
 var body:Node3D=game.jeep.nodes.body
 var side=-1.0 if review_seat in ['passenger','rear-left']else 1.0
 var rear=review_seat.begins_with('rear-')
 game.camera.fov=48;game.camera.cull_mask=5
 game.camera.global_position=body.to_global(Vector3(side*3.5,1.7,2.8 if rear else 1.9))
 game.camera.look_at(body.to_global(Vector3(0,1.13,1.0 if rear else .10)))
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png('res://adventure/review/interaction-v2/'+label+'.png')
 print('OCCUPANT_SHOT ',label,' ',game.person.pose_errors,' contacts ',game.person.interaction_contacts)
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 game.camera_rig=ReviewCamera.new();game.camera_rig.owner_review=self
 for id in ['driver','passenger','rear-left','rear-right']:
  review_seat=id;var action={'driver':'enter','passenger':'enter-passenger','rear-left':'enter-rear-left','rear-right':'enter-rear-right'}[id]
  if id.begins_with('rear-')and not game.state.tailgate:
   game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y);game.request_action('tailgate')
   await wait_for(func():return game.policy.is_on_foot(),9)
  game.walker.settle(game.director.stance(action),game.jeep.rotation.y);game.request_action(action)
  await create_timer(2.30).timeout;await shot(id+'-step')
  await create_timer(.70).timeout;await shot(id+'-turn')
  await create_timer(maxf(.01,game.director.duration-.65-game.director.clock)).timeout;await shot(id+'-settle')
  if not await wait_for(func():return game.policy.is_seated(),4):push_error('Seat did not finish '+id);game.finish(1);return
  await shot(id+'-seated')
  if id=='driver':
   override_camera=false;game.camera_rig.vehicle_view=1;game.request_action('start-stop');await create_timer(.8).timeout;await shot('driver-ignition')
   game.request_action('start-stop');await create_timer(.5).timeout
   game.held_keys[KEY_A]=true;await create_timer(.35).timeout;await shot('driver-steering-small');await create_timer(.6).timeout;await shot('driver-steering-lock');game.held_keys.clear()
   override_camera=true
  game.request_action('exit');await create_timer(2.1).timeout;await shot(id+'-exit')
  if not await wait_for(func():return game.policy.is_on_foot(),5):push_error('Exit did not finish '+id);game.finish(1);return
 review_seat='driver'
 for action in ['bonnet','battery','battery','fuel-cap','rear-curtain','rear-curtain','hubs','bonnet','tailgate','tailgate']:
  game.walker.settle(game.director.stance(action),game.jeep.rotation.y);game.request_action(action)
  await wait_for(func():return game.director.service_started,2)
  var duration=game.director.duration
  await create_timer(duration*.45).timeout;await shot(action+'-'+('open'if game.director.service_opening else 'close'))
  await wait_for(func():return game.policy.is_on_foot(),duration+4)
 print('OCCUPANT_REVIEW_COMPLETE');game.finish()
