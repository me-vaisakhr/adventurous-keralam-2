extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate();root.add_child(scene)
 var deadline=Time.get_ticks_msec()+20000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 var fx=scene.jeep.get_node_or_null('CollisionEffects')
 if fx==null:push_error('Collision particles missing');scene.finish(1);return
 var frame=scene.state.duplicate(true)
 frame.impact={'id':1,'kind':'wall','speed':2.0,'x':2,'y':.7,'z':0,'nx':-1,'nz':0,'ground':'tar','glass':[],'time':frame.look.time}
 frame.impacts=[frame.impact.duplicate(true)]
 fx.trigger(frame)
 var fade:Gradient=fx.dust_fade
 var fades:bool=fade.sample(.12).a>.8 and fade.sample(1).a<.01
 var light:int=fx.debris.size()
 fx.trigger(frame)
 var once:bool=fx.burst_count==1 and fx.debris.size()==light
 frame.impact.id=2;frame.impact.speed=10;frame.impact.glass=['windscreen']
 frame.impacts.append(frame.impact.duplicate(true))
 fx.trigger(frame)
 var scaled:bool=fx.debris.size()>light*2
 var glass:=false
 for p in fx.debris:glass=glass or p.kind==2
 var origin:bool=fx.last_origin.distance_to(Vector3(2,.7,0))<.001
 var before:Transform3D=fx.global_transform
 scene.jeep.position+=Vector3(10,0,0)
 var world_space:bool=fx.global_transform.is_equal_approx(before)
 for i in range(3,35):
  frame.impact.id=i;frame.impacts=[frame.impact.duplicate(true)];fx.trigger(frame)
 var bounded:bool=fx.debris.size()<=240 and fx.clouds.size()<=128
 fx._process(4.0)
 var cleanup:bool=fx.debris.is_empty() and fx.clouds.is_empty()
 print('COLLISION_PARTICLES once=',once,' scales=',scaled,' glass_on_break=',glass,' contact_origin=',origin,' world_space=',world_space,' bounded=',bounded,' cleanup=',cleanup,' natural_fade=',fades)
 scene.finish(0 if once and scaled and glass and origin and world_space and bounded and cleanup and fades else 1)
