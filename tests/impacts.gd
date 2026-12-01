extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate()
 root.add_child(scene)
 var deadline=Time.get_ticks_msec()+20000
 while (scene.state.is_empty() or int(scene.state.get('collisionCount',0))!=scene.scenery.collision_obstacles.size()) and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 var count:int=scene.scenery.collision_obstacles.size()
 var registered:bool=count>50 and int(scene.state.get('collisionCount',0))==count
 var f=FileAccess.open('res://docs/verification/scenery-colliders.json',FileAccess.WRITE)
 f.store_string(JSON.stringify(scene.scenery.collision_obstacles))
 var frame=scene.state.duplicate(true)
 frame.impact={'id':1000,'kind':'wall','speed':6.0,'x':0,'z':0,'time':0}
 scene.sound.update(frame,.016,scene.jeep.nodes.engine_assembly.global_position)
 var hit:AudioStreamPlayer3D=scene.sound.effects['body-impact']
 var audible:bool=hit.playing and hit.volume_db> -20
 scene.jeep.apply_state(frame,.016,scene.scenery)
 var jolts:bool=scene.jeep.impact_jolt>0 and scene.jeep.impact_strength>.5
 await create_timer(.12).timeout
 var position_before=hit.get_playback_position()
 scene.sound.update(frame,.016,scene.jeep.nodes.engine_assembly.global_position)
 var once:bool=hit.get_playback_position()>=position_before-.01
 print('COLLISION_NATIVE registered=',registered,' solids=',count,' impact_sound=',audible,' once_per_impact=',once,' contact_shudder=',jolts)
 scene.finish(0 if registered and audible and once and jolts else 1)
