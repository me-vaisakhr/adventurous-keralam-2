extends SceneTree
func _initialize() -> void:call_deferred('run')
func run() -> void:
 var scene=(load('res://main.tscn') as PackedScene).instantiate();root.add_child(scene)
 var deadline=Time.get_ticks_msec()+20000
 while scene.state.is_empty() and Time.get_ticks_msec()<deadline:await process_frame
 if scene.state.is_empty():scene.finish(1);return
 scene.set_process(false)
 var v=scene.jeep
 var frame=scene.state.duplicate(true)
 frame.jeep.body.dents=[{'along':1.8,'across':0,'height':.85,'radius':.6,'depth':.18}]
 frame.jeep.body.glass.windscreen='cracked'
 frame.jeep.broken=['headlamp-left']
 v.apply_state(frame,.016,scene.scenery)
 while v.get_node('VehicleDamage').is_busy():await process_frame
 var has_damage=v.has_node('VehicleDamage')
 var deformed:bool=has_damage and v.get_node('VehicleDamage').max_displacement>.02
 var material:ShaderMaterial=v.nodes.windscreen_pane.get_active_material(0)
 var cracked:bool=int(material.get_shader_parameter('damage_state'))==1
 var failed_lamp:bool=not v.headlights[0].visible
 frame.jeep.body.glass.windscreen='broken'
 v.apply_state(frame,.016,scene.scenery)
 var broken:bool=int(material.get_shader_parameter('damage_state'))==2
 # Repair must restore geometry and glass, rather than retaining a visual wreck.
 v.apply_state(scene.state,.016,scene.scenery)
 var restored:bool=v.get_node('VehicleDamage').max_displacement==0 and int(material.get_shader_parameter('damage_state'))==0
 scene.set_process(true)
 var event:=InputEventKey.new();event.physical_keycode=KEY_BACKSPACE;event.keycode=KEY_BACKSPACE;event.pressed=true
 scene._input(event)
 await create_timer(1.0).timeout
 var recovered:bool=scene.state.jeep.engine=='stopped' and int(scene.state.get('recoveries',0))>0 and not scene.recovery_pending
 var first_recovery:int=scene.state.get('recoveries',0)
 event.physical_keycode=KEY_F9;event.keycode=KEY_F9
 scene._input(event)
 await create_timer(.6).timeout
 var f9:bool=int(scene.state.get('recoveries',0))>first_recovery
 print('F9_INPUT_BINDING ',f9)
 print('RECOVERY_DIAG connected=',scene.connected,' state=',scene.state.jeep.engine,' notice=',scene.state.notice,' client_key=',scene.key_on,' gear=',scene.gear)
 print('DAMAGE_VISUAL deformed=',deformed,' cracked=',cracked,' broken=',broken,' lamp_off=',failed_lamp,' repaired=',restored,' backspace_recovery=',recovered)
 scene.finish(0 if deformed and cracked and broken and failed_lamp and restored and recovered and f9 else 1)
