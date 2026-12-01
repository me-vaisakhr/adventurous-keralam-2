extends SceneTree
var game
func _initialize()->void:call_deferred('run')
func wait_for(test:Callable,seconds:float)->bool:
 var end=Time.get_ticks_msec()+int(seconds*1000)
 while not test.call()and Time.get_ticks_msec()<end:await process_frame
 return bool(test.call())
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png('res://adventure/review/interaction-v2/'+label+'.png')
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await wait_for(func():return game.adventure_ready,25):game.finish(1);return
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y);game.request_action('enter')
 if not await wait_for(func():return game.policy.is_seated(),7):game.finish(1);return
 game.camera_rig.vehicle_view=1;game.camera_rig.look_hold=0
 await create_timer(.4).timeout;await shot('cabin-neutral')
 game.request_action('start-stop');await create_timer(.95).timeout;await shot('cabin-ignition')
 print('CABIN_EYE ',game.person.eye_offset,' ',game.camera.global_position,' ',game.person.pose_errors)
 game.request_action('start-stop');await create_timer(.5).timeout
 game.held_keys[KEY_A]=true;await create_timer(.2).timeout;await shot('cabin-steer-one');await create_timer(.6).timeout;await shot('cabin-steer-two');game.held_keys.clear()
 game.finish()
