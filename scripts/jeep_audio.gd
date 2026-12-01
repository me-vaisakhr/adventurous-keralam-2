extends Node3D
# Recorded diesel beds; state changes drive short, restrained mechanical cues.
var idle: AudioStreamPlayer3D
var loaded: AudioStreamPlayer3D
var starter: AudioStreamPlayer3D
var effects: Dictionary = {}
var previous: Dictionary = {}
var indicator_clock := 0.0
var wiper_clock := 0.0
var smooth_rpm := 800.0
var smooth_load := 0.0
var mix_gain := 0.0
var last_impact_id := 0
var muted := false
var shutdown_time := 0.0
var shutdown_duration := 1.0
var shutdown_pitch := 1.0
var shutdown_gain := 0.0
var shutdown_load := 0.0
var shutdown_clatter_played := false

func player(asset: String,looped: bool) -> AudioStreamPlayer3D:
 var p:=AudioStreamPlayer3D.new()
 var stream:AudioStreamWAV=load('res://assets/audio/'+asset+'.wav').duplicate()
 if looped:
  stream.loop_mode=AudioStreamWAV.LOOP_FORWARD
  stream.loop_begin=0
  stream.loop_end=stream.data.size()/2
 p.stream=stream
 p.volume_db=-80
 p.max_distance=45
 p.unit_size=4
 p.panning_strength=.55
 add_child(p)
 if looped:p.play()
 return p

func _ready() -> void:
 idle=player('diesel-idle',true)
 loaded=player('diesel-load',true)
 starter=player('starter',true)
 for asset in ['key-click','indicator-click','gear-thunk','gear-select','body-impact','glass-break','shutdown-clatter','latch','wiper']:effects[asset]=player(asset,false)

func cue(asset:String,db:float=-17) -> void:
 if muted:return
 var p:AudioStreamPlayer3D=effects[asset]
 p.volume_db=db
 p.play()

func update(state:Dictionary,dt:float,position_world:Vector3) -> void:
 global_position=position_world
 if state.is_empty():return
 var impact:Dictionary=state.get('impact',{})
 var shattered:bool=not impact.get('glass',[]).is_empty()
 for event in state.get('impacts',[]):
  if int(event.get('id',0))>last_impact_id and not event.get('glass',[]).is_empty():shattered=true
 if int(impact.get('id',0))>last_impact_id:
  last_impact_id=int(impact.id)
  if not muted:
   var hit:AudioStreamPlayer3D=effects['body-impact']
   hit.volume_db=lerpf(-23,-5,clampf(float(impact.speed)/9.0,0,1))
   hit.pitch_scale=.82 if impact.get('kind','wall')=='tree' else 1.0
   hit.top_level=true
   hit.global_position=Vector3(float(impact.x),float(impact.get('y',.7)),float(impact.z))
   hit.play()
   if shattered:cue('glass-break',-13)
 var j:Dictionary=state.jeep
 var c:Dictionary=state.controls
 var running:bool=j.engine=='running'
 var cranking:bool=j.engine=='cranking'
 var powered:bool=state.get('batteryConnected',true) and float(j.charge)>1
 if not previous.is_empty() and previous.jeep.engine=='running' and not running:
  shutdown_duration=clampf(smooth_rpm/1500.0+.35,.85,1.6) if c.key=='off' or c.get('stop',false) else .48
  if j.engine=='seized':shutdown_duration=.28
  shutdown_time=shutdown_duration
  shutdown_pitch=idle.pitch_scale
  shutdown_gain=mix_gain
  shutdown_load=smooth_load
  shutdown_clatter_played=false
 var blend:=1.0-exp(-dt*7)
 smooth_rpm=lerpf(smooth_rpm,maxf(600,float(state.rpm)),blend)
 smooth_load=lerpf(smooth_load,float(c.throttle) if running else 0.0,blend)
 var pitch:=clampf(pow(smooth_rpm/850.0,.52),.78,2.2)
 if running:
  shutdown_time=0
  mix_gain=move_toward(mix_gain,0.0 if muted else 1.0,dt*3)
 elif shutdown_time>0:
  shutdown_time=maxf(0,shutdown_time-dt)
  var remaining:=shutdown_time/shutdown_duration
  pitch=lerpf(.24,shutdown_pitch,pow(remaining,.65))
  mix_gain=shutdown_gain*pow(remaining,.7)*(0.92+.08*sin(remaining*remaining*42.0)) if not muted else 0.0
  smooth_load=shutdown_load*remaining
  if remaining<.25 and not shutdown_clatter_played:
   cue('shutdown-clatter',-18)
   effects['shutdown-clatter'].pitch_scale=.7
   shutdown_clatter_played=true
 else:mix_gain=move_toward(mix_gain,0.0,dt*8)
 idle.pitch_scale=pitch
 loaded.pitch_scale=pitch*.985
 idle.volume_db=linear_to_db(maxf(.0001,mix_gain*(1.0-smooth_load*.65)))-10
 loaded.volume_db=linear_to_db(maxf(.0001,mix_gain*smooth_load))-12
 starter.pitch_scale=clampf(float(state.rpm)/220.0,.7,1.15)
 starter.volume_db=-13 if cranking and powered and not muted else -80
 if not previous.is_empty():
  if c.key!=previous.controls.key and powered:cue('key-click',-18)
  if j.gear!=previous.jeep.gear:cue('gear-select',-15 if j.gear=='N' else -12)
  if c.handbrake!=previous.controls.handbrake:cue('gear-thunk',-17)
  for key in ['doorLeft','doorRight','bonnet','tailgate','fuelCap']:
   if state.get(key,false)!=previous.get(key,false):cue('latch',-15)
 indicator_clock+=dt
 if powered and c.key!='off' and state.get('indicator','none')!='none':
  if indicator_clock>=.42:
   indicator_clock=fmod(indicator_clock,.42);cue('indicator-click',-22)
 else:indicator_clock=0
 wiper_clock+=dt
 if powered and state.get('wiper',false):
  if wiper_clock>=.7:
   wiper_clock=fmod(wiper_clock,.7);cue('wiper',-25)
 else:wiper_clock=0
 previous=state.duplicate(true)

func stop_all() -> void:
 for child in get_children():
  if child is AudioStreamPlayer3D:child.stop()
