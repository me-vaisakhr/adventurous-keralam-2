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
 game.walker.settle(game.director._flat(Vector3(1.23,0,1.30)),game.jeep.rotation.y)
 var obstacle=StaticBody3D.new();obstacle.collision_layer=1;obstacle.collision_mask=0;game.add_child(obstacle)
 var shape=CollisionShape3D.new();var box=BoxShape3D.new();box.size=Vector3(.8,1.8,.12);shape.shape=box;obstacle.add_child(shape)
 obstacle.global_transform=game.jeep.nodes.body.global_transform*Transform3D(Basis.IDENTITY,Vector3(1.23,.85,.80))
 await physics_frame;await physics_frame
 check(game.director._route_clear('driver',game.director.stance('enter')),'fixture blocks the approach without blocking the authored doorway route')
 game.request_action('enter')
 check(game.policy.is_on_foot()and not game.walker.capsule.disabled,'blocked approach cannot teleport the actor through a wall')
 if not game.policy.is_on_foot():game.director.reset()
 obstacle.queue_free();await physics_frame;await physics_frame
 game.walker.settle(game.director.stance('enter-rear-right'),game.jeep.rotation.y)
 game.request_action('enter-rear-right')
 check(game.policy.is_on_foot(),'closed tailgate requires exterior access before rear boarding')
 if not game.policy.is_on_foot():game.director.reset()
 print('ACCESS_SAFETY_FAILURES ',failures);game.finish(0 if failures.is_empty()else 1)
