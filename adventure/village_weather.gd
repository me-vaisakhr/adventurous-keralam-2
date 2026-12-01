extends Node
## Seasonal weather follows the same calendar as the fields and vegetation.
const MODES := ["Automatic", "Sunny", "Gathering clouds", "Monsoon rain", "Thunderstorm", "Clearing", "Winter mist", "Drizzle"]
var mode:=0
var fireflies:Node3D
var rain:=0.
var cloud:=.22
var mist:=0.
var wind:=.24
var flash:=0.
var thunder_delay:=-1.
var next_flash:=8.
var seconds:=0.
var update_in:=0.
var retry:=0.
var current:="Sunny"
var sound:=AudioStreamPlayer.new()
var rain_sound:=AudioStreamPlayer.new()
var rng:=RandomNumberGenerator.new()

func _ready()->void:
	rng.randomize()
	sound.stream=preload("res://adventure/assets/audio/distant-thunder.wav")
	rain_sound.stream=preload("res://adventure/assets/audio/monsoon-rain.wav")
	add_child(sound)
	rain_sound.stream=rain_sound.stream.duplicate()
	rain_sound.stream.loop_mode=AudioStreamWAV.LOOP_FORWARD
	rain_sound.stream.loop_end=int(rain_sound.stream.get_length()*rain_sound.stream.mix_rate)
	add_child(rain_sound)
	rain_sound.volume_db=-60.

func hour(days:float)->float:
	return fposmod(days*24.+16.,24.)

func period_label(days:float)->String:
	var h:=hour(days)
	if h<5.:return "Night"
	if h<7.:return "Dawn"
	if h<11.:return "Morning"
	if h<14.:return "Midday"
	if h<17.5:return "Afternoon"
	if h<19.:return "Dusk"
	return "Night"

func clock_text(days:float)->String:
	var minutes:=floori(hour(days)*60.)
	return "%02d:%02d"%[minutes/60,minutes%60]

func next_time(life)->void:
	var now:=hour(life.days)
	for offset in [6.,12.,18.,24.,30.]:
		if offset>now+.04:
			life.days+=(offset-now)/24.
			break

func season(days:float)->String:
	var month:=floori(fposmod(days,365.)*12./365.)
	if month<2:return "Winter"
	if month<5:return "Pre-monsoon"
	if month<9:return "Southwest monsoon"
	return "Northeast monsoon"

func target(days:float)->int:
	if mode>0:return mode
	var block:=floori(days*6.)
	var phase:=fposmod(days*6.,1.)
	var roll:=fposmod(sin(block*17.73+9.1)*43758.5,1.)
	var period:=season(days)
	var chance:=.72 if period=="Southwest monsoon" else .52 if period=="Northeast monsoon" else .32 if period=="Pre-monsoon" else .08
	if roll<chance:
		if phase<.22:return 2
		if phase<.32 or (phase>=.63 and phase<.74):return 7
		if phase<.69:return 4 if roll<chance*.28 else 3
		if phase<.90:return 5
	if hour(days)>3.5 and hour(days)<8.5 and (period=="Winter" or phase>.70):return 6
	return 1

func tick(game,dt:float)->void:
	var scenery=game.scenery
	var days:float=scenery.life.days
	seconds+=dt
	var weather:=target(days)
	current=MODES[weather]
	var rain_target:=1. if weather==4 else .76 if weather==3 else .17 if weather==7 else 0.
	var blend:=1.-exp(-dt/5.)
	rain=lerpf(rain,rain_target,blend)
	cloud=lerpf(cloud,[0.,.16,.81,.94,.99,.52,.32,.77][weather],blend)
	mist=lerpf(mist,1. if weather==6 else rain*.24,blend)
	wind=lerpf(wind,[0.,.24,.68,.78,1.,.40,.13,.32][weather],blend)
	if not fireflies:
		fireflies=preload("res://adventure/fireflies.gd").new()
		scenery.add_child(fireflies)
		fireflies.build(scenery)
	fireflies.update_activity(hour(days),rain,seconds)
	var wet_road:bool=rain>.30 or (game.state.wet and rain>.09)
	var sun:=maxf(0.,sin((hour(days)-6.)*TAU/24.))*(1.-cloud*.8)
	scenery.life.rain_balance(dt,rain,sun,wind,season(days)=="Winter")
	RenderingServer.global_shader_parameter_set("puddle_mm",scenery.life.puddle_mm)
	game.world_extension.field.rain_runoff(dt,rain)
	retry-=dt
	if game.state.wet!=wet_road and retry<=0.:
		game.send_message({"type":"action","action":"weather"})
		retry=1.
	scenery.rain.global_position=game.camera.global_position+Vector3.UP*10.
	scenery.rain_intensity=rain
	scenery.rain.draw_pass_1.size=Vector3(.003+rain*.002,.055+rain*.125,.003+rain*.002)
	scenery.rain.amount_ratio=rain
	scenery.rain.emitting=rain>.025
	scenery.rain.process_material.gravity=Vector3(3.*wind,-8.,wind)
	scenery.rain.process_material.direction=Vector3(.28*wind,-1.,.09*wind)
	scenery.rain.draw_pass_1.material.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	if rain>.025 and not rain_sound.playing:rain_sound.play()
	if rain<.012 and rain_sound.playing:rain_sound.stop()
	rain_sound.volume_db=linear_to_db(maxf(.001,rain*.45)) if not game.sound.muted else -80.
	flash=move_toward(flash,0.,dt*5.)
	if thunder_delay>=0.:
		thunder_delay-=dt
		if thunder_delay<0. and not game.sound.muted:
			sound.pitch_scale=rng.randf_range(.84,1.07)
			sound.play()
	if weather==4 and rain>.55:
		next_flash-=dt
		if next_flash<=0.:
			flash=1.
			thunder_delay=rng.randf_range(1.3,4.8)
			next_flash=rng.randf_range(14.,38.)
	update_in-=dt
	if update_in>0. and flash<=0.:return
	update_in=.2
	var angle:float=(hour(days)-6.)*TAU/24.
	var elevation:=sin(angle)
	var daylight:=smoothstep(-.12,.26,elevation)
	var dusk:=(1.-smoothstep(.02,.45,absf(elevation)))*daylight
	var light=scenery.sunlight
	light.rotation=Vector3(-asin(clampf(elevation*.91,-1.,1.)),-atan2(cos(angle),.38),0.)
	light.light_energy=maxf(0.,elevation)*1.85*(1.-cloud*.80)+flash*.85
	light.light_color=Color("#fff3dc").lerp(Color("#ffae75"),dusk).lerp(Color("#c3cfdf"),cloud*.63)
	light.shadow_opacity=daylight*(1.-cloud*.68)
	var env:Environment=scenery.world_environment.environment
	env.ambient_light_color=Color("#869bb7").lerp(Color("#f3ecdc"),daylight)
	env.ambient_light_sky_contribution=lerpf(.10,1.,daylight)
	env.ambient_light_energy=lerpf(.35,.66,daylight)+flash*.75
	env.fog_light_color=Color("#202d46").lerp(Color("#c5cfd0"),daylight).lerp(Color("#8c9b9e"),rain*daylight)
	env.fog_density=.0016+.014*mist+.004*rain
	env.fog_height=1.2
	env.fog_height_density=.024*mist
	var sky:ShaderMaterial=env.sky.sky_material
	sky.set_shader_parameter("sun_direction",light.global_basis.z.normalized())
	sky.set_shader_parameter("moon_direction",-light.global_basis.z.normalized())
	sky.set_shader_parameter("storm",cloud)
	sky.set_shader_parameter("daylight",daylight)
	sky.set_shader_parameter("twilight",dusk)
	sky.set_shader_parameter("illumination",flash)
	sky.set_shader_parameter("drift",Vector2(seconds*.003,seconds*.0008))
	RenderingServer.global_shader_parameter_set("village_wind",wind*(.85+.15*sin(seconds*.73)))
	RenderingServer.global_shader_parameter_set("village_rain",rain)
