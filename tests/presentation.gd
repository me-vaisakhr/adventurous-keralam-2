extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate()
 root.add_child(scene)
 var deadline=Time.get_ticks_msec()+15000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 var ok=true
 if not scene.has_node('JeepAudio'):
  push_error('Recorded diesel audio mixer missing');ok=false
 if not scene.jeep.has_node('MirrorReflections'):
  push_error('Live mirror reflections missing');ok=false
 var p=scene.jeep.exhaust
 if p.local_coords or not p.process_material.scale_curve:
  push_error('Exhaust must expand from the pipe and stay in world space');ok=false
 if scene.has_node('JeepAudio'):
  var frame=scene.state.duplicate(true)
  frame.jeep.engine='running';frame.rpm=900;frame.controls.throttle=.5
  scene.sound.update(frame,.4,scene.jeep.nodes.engine_assembly.global_position)
  ok=ok and scene.sound.idle.playing and scene.sound.idle.volume_db> -30
  frame.jeep.engine='stopped'
  scene.sound.update(frame,1.0,scene.jeep.nodes.engine_assembly.global_position)
  ok=ok and scene.sound.idle.volume_db< -60 and scene.sound.starter.volume_db< -60
 if scene.jeep.has_node('MirrorReflections'):
  ok=ok and scene.jeep.get_node('MirrorReflections').mirrors.size()==2
 # Shared world data agrees with the known workshop/hill sampling points.
 ok=ok and scene.scenery.height_at(0,0)==0 and scene.scenery.height_at(125,55)>1.5
 print('PRESENTATION_FEATURES ',ok)
 scene.finish(0 if ok else 1)
