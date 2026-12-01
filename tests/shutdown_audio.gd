extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var sound=load('res://scripts/jeep_audio.gd').new();root.add_child(sound)
 var frame={'jeep':{'engine':'running','charge':40,'gear':'N'},'controls':{'key':'on','throttle':0,'gear':'N','handbrake':true,'stop':false},'rpm':850,'batteryConnected':true}
 for i in range(60):sound.update(frame,1.0/60,Vector3.ZERO)
 var initial_pitch=sound.idle.pitch_scale
 frame.jeep.engine='stopped';frame.controls.key='off';frame.rpm=0
 for i in range(24):sound.update(frame,1.0/60,Vector3.ZERO)
 var audible=sound.idle.volume_db> -45
 var slowing=sound.idle.pitch_scale<initial_pitch*.85
 for i in range(120):sound.update(frame,1.0/60,Vector3.ZERO)
 var finished=sound.idle.volume_db< -60
 print('SHUTDOWN_AUDIO audible_rundown=',audible,' decreasing_pitch=',slowing,' quiet_after_tail=',finished)
 quit(0 if audible and slowing and finished else 1)
