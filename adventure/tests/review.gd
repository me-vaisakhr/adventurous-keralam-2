extends SceneTree
var game
func _initialize()->void:call_deferred('run')
func ready_game()->bool:
 var until=Time.get_ticks_msec()+25000
 while not game.adventure_ready and Time.get_ticks_msec()<until:await process_frame
 return game.adventure_ready
func shot(label:String)->void:
 await process_frame;await RenderingServer.frame_post_draw
 root.get_texture().get_image().save_png('res://adventure/review/'+label+'.png')
func run()->void:
 game=load('res://adventure/adventure.tscn').instantiate();root.add_child(game)
 if not await ready_game():game.finish(1);return
 await create_timer(.5).timeout;await shot('01-on-foot')
 game.walker.settle(game.director.stance('enter'),game.jeep.rotation.y-PI/2)
 game.request_action('enter');await create_timer(.90).timeout;await shot('02-door-reach')
 await create_timer(.95).timeout;await shot('03-climb-in')
 await create_timer(1.45).timeout
 game.camera_rig.vehicle_view=2;game.camera_rig.yaw=.2;game.camera_rig.pitch=.20;game.camera_rig.look_hold=20
 await create_timer(.4).timeout;await shot('04-driver-outside')
 game.camera_rig.vehicle_view=1
 await create_timer(.4).timeout;await shot('05-driver-interior')
 game.request_action('exit');await create_timer(3.0).timeout
 game.walker.settle(game.director.stance('bonnet'),game.jeep.rotation.y-PI/2);game.request_action('bonnet')
 game.camera_rig.yaw=-.9;game.camera_rig.pitch=.2;game.camera_rig.distance=4.0
 await create_timer(1.2).timeout;await shot('06-bonnet-service')
 await create_timer(1.1).timeout
 game.walker.settle(game.director.stance('tailgate'),game.jeep.rotation.y);game.request_action('tailgate')
 game.camera_rig.yaw=1.25;game.camera_rig.pitch=.18
 await create_timer(1.2).timeout;await shot('07-tailgate-service')
 await create_timer(1.1).timeout;game.set_menu(true);await shot('08-service-menu');game.set_menu(false)
 game.walker.settle(Vector3(-22,0,-1.3),0);game.camera_rig.yaw=-.5;game.camera_rig.pitch=.26;game.camera_rig.distance=6
 await create_timer(.5).timeout;await shot('09-tea-depot')
 print('ADVENTURE_REVIEW_READY');game.finish()
