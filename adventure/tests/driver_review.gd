extends SceneTree
func _initialize()->void:call_deferred('run')
func run()->void:
 var game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 var limit=Time.get_ticks_msec()+25000
 while not game.adventure_ready and Time.get_ticks_msec()<limit:await process_frame
 if not game.adventure_ready:game.finish(1);return
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2);game.request_action('enter')
 await create_timer(3.4).timeout;game.camera_rig.vehicle_view=1
 await create_timer(.5).timeout;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png('res://adventure/review/driver-grip.png')
 print('DRIVER_REVIEW_CONTACTS ',game.person.pose_errors);game.finish()
