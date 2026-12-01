extends RefCounted
## Slow village clock, independent of render rate. Each route accumulates its own use.
signal before_store
const PATH := "user://village-landscape.cfg"
const MONTHS := ["January","February","March","April","May","June","July","August","September","October","November","December"]
var livestock_seed := randi()
var days := 46.
var day_seconds:=120.
# Hand-operated scoops move real litres in real seconds. Use the same
# timescale for field evaporation during a turn at the wheel.
var treading_water := false
var moisture := .12
var wear := PackedFloat32Array([.32,.19,.26])
# One painted cell is roughly a square metre. Save traffic with the calendar.
const WIDTH:=256
const HEIGHT:=192
var use_map:=Image.create(WIDTH,HEIGHT,false,Image.FORMAT_R8)
var use_tex:=ImageTexture.create_from_image(use_map)
var dirty:=false
var paddy_day:=-1.
var paddy_depth:=[.03,.03,.03,.03,.03,.03,.03,.03]
var paddy_saturation:=[.8,.8,.8,.8,.8,.8,.8,.8]
var paddy_lodged:=[0.,0.,0.,0.,0.,0.,0.,0.]
var paddy_cut:=[-100000,-100000,-100000,-100000,-100000,-100000,-100000,-100000]
var paddy_handfuls:=0
var paddy_sheaves:=PackedVector3Array()
var paddy_sheaf_sizes:=PackedByteArray()
var paddy_harvest_cycles:=[-100000,-100000,-100000,-100000,-100000,-100000,-100000,-100000]
var paddy_harvested:=[{},{},{},{},{},{},{},{}]
# Cubic metres in the station forebay; turbine discharge becomes available at the irrigation intake.
var storage:=16800.
var release_mode:=0
var feeder_on:=true
var line_faults:Dictionary={}
var pump_connected:=true
var output_kw:=0.
var release_flow:=0.
var pump_flow:=0.
var bypass_flow:=0.
var spill_flow:=0.
func dispatch_water(dt:float,rain:float)->void:
	var seconds:=dt*86400./day_seconds
	if seconds<=0.:return
	var available:=storage+seconds*(.028+.40*rain)
	var reserve:=2400.
	var turbine:=minf(.22,maxf(0.,available-reserve)/seconds)
	var head:=3.+4.*clampf(storage/24000.,0.,1.)
	output_kw=9.81*head*turbine*.74
	var release:=turbine*seconds
	storage=minf(24000.,available-release)
	spill_flow=maxf(0.,available-release-storage)/seconds
	var river:=turbine+spill_flow
	var roster:=fposmod(days*24.+16.,24.)<12.
	release_flow=minf(.09,river*.68) if release_mode==1 or (release_mode==0 and roster) else 0.
	pump_flow=minf(.012,river-release_flow) if feeder_on and pump_connected and output_kw>1.5 and release_flow>0. else 0.
	bypass_flow=river-release_flow-pump_flow

var home_changes:Dictionary={}
var puddle_mm:=0.
var channel_rise:=0.
var air_c:=26.
var spill_litres:=0.

func surface_depth_mm(x:float,z:float)->float:
	var lip:=17.+5.*sin(x*.87+.55*sin(z*1.13))+3.*cos(z*1.6-x*.45)+2.*sin(x*1.51+z*.74)
	var terrain=preload("res://scripts/test_world.gd")
	var dx:float=terrain.height_at(x+.5,z)-terrain.height_at(x-.5,z)
	var dz:float=terrain.height_at(x,z+.5)-terrain.height_at(x,z-.5)
	return maxf(0.,puddle_mm-lip)*smoothstep(.985,.998,1./sqrt(1.+dx*dx+dz*dz))

func rain_balance(dt:float,intensity:float,sun:float,wind:float,winter:bool)->void:
	# One real second represents one minute outdoors with the adventure clock.
	var minutes:=dt*1440./day_seconds
	air_c=(22. if winter else 25.)+sun*(8.-4.*intensity)-2.*intensity
	var evaporation:float=(.006+.008*maxf(0.,air_c-20.)*sun+.012*wind)*(1.-intensity)
	var input:=minutes*intensity*.82
	puddle_mm=clampf(puddle_mm+input-minutes*(evaporation+.035),0.,16.)
	channel_rise=maxf(0.,channel_rise+(input*1.8-minutes*(.13+evaporation))*.001)
	var spill:=minf(maxf(0.,channel_rise-.09),minutes*.002)
	channel_rise-=spill
	spill_litres=spill*480.*1000.

var rainfall := 0.
var revision := 0
var plant_changes:Dictionary={}
var flowers_collected:Dictionary={}

func advance(dt:float, raining:bool) -> void:
	days += dt/(86400. if treading_water and day_seconds==120. else day_seconds)
	var target := 1. if raining else 0.
	moisture = lerpf(moisture,target,1.-exp(-dt/(7. if raining else 48.)))
	if raining:
		rainfall+=dt
		for i in wear.size():wear[i]=minf(1.,wear[i]+dt*[.000002,.00004,.00009][i])

func travel(surface:String, metres:float, at:Vector2) -> void:
	var i:=["tar","laterite","mud"].find(surface)
	if i<0 or metres<=0.:return
	wear[i]=minf(1.,wear[i]+metres*(.000018 if i==0 else .00011)*(1.+moisture))
	var x:=clampi(int((at.x+75.)/310.*WIDTH),0,WIDTH-1)
	var y:=clampi(int((at.y+70.)/205.*HEIGHT),0,HEIGHT-1)
	# Accumulate sub-byte steps before quantising the field.
	var key:=y*WIDTH+x
	var intensity:float=use_remainder.get(key,0.)+metres*(.012 if i==0 else .043)*(1.+moisture)
	if intensity>=1./255.:
		var before:=use_map.get_pixel(x,y).r
		use_map.set_pixel(x,y,Color(minf(1.,before+intensity),0,0))
		dirty=true
		use_remainder.erase(key)
	else:use_remainder[key]=intensity

var use_remainder:Dictionary={}

func maintain(index:int, road:Dictionary) -> void:
	wear[["tar","laterite","mud"].find(road.surface)]=.03
	for point in road.points:
		var x:=int((float(point[0])+75.)/310.*WIDTH)
		var y:=int((float(point[1])+70.)/205.*HEIGHT)
		var radius:=ceili(float(road.width)*.55)+1
		var rect:=Rect2i(x-radius,y-radius,radius*2+1,radius*2+1).intersection(Rect2i(0,0,WIDTH,HEIGHT))
		use_map.fill_rect(rect,Color.BLACK)
		for row in range(rect.position.y,rect.end.y):
			for col in range(rect.position.x,rect.end.x):use_remainder.erase(row*WIDTH+col)
	dirty=true

func next_month() -> void:
	days+=365./12.
	revision+=1

func month() -> String:
	return MONTHS[int(fposmod(days,365.)*12./365.)]

func store(path:String=save_path()) -> void:
	before_store.emit()
	var cfg:=ConfigFile.new()
	for key in ["storage","release_mode","feeder_on","line_faults"]:cfg.set_value("district",key,get(key))
	cfg.set_value("village","livestock_seed",livestock_seed)
	cfg.set_value("village","homes",home_changes)
	cfg.set_value("village","plants",plant_changes)
	cfg.set_value("village","flowers",flowers_collected)
	cfg.set_value("village","traffic",use_map.get_data().compress(FileAccess.COMPRESSION_DEFLATE))
	cfg.set_value("paddy","day",paddy_day)
	for key in ["paddy_depth","paddy_saturation","paddy_lodged","paddy_cut","paddy_harvest_cycles","paddy_harvested"]:cfg.set_value("paddy",key,get(key))
	cfg.set_value("paddy","handfuls",paddy_handfuls)
	cfg.set_value("paddy","sheaves",paddy_sheaves)
	cfg.set_value("paddy","sheaf_sizes",paddy_sheaf_sizes)
	cfg.set_value("village","puddle_mm",puddle_mm)
	cfg.set_value("village","channel_rise",channel_rise)
	cfg.set_value("village","days",days)
	cfg.set_value("village","moisture",moisture)
	cfg.set_value("village","wear",wear)
	cfg.set_value("village","rainfall",rainfall)
	if cfg.save(path+".tmp")==OK:DirAccess.rename_absolute(ProjectSettings.globalize_path(path+".tmp"),ProjectSettings.globalize_path(path))

func restore(path:String=save_path()) -> void:
	var cfg:=ConfigFile.new()
	if cfg.load(path)!=OK:return
	livestock_seed=int(cfg.get_value("village","livestock_seed",5279))
	storage=clampf(cfg.get_value("district","storage",16800.),0.,24000.)
	release_mode=clampi(cfg.get_value("district","release_mode",0),0,2)
	line_faults=cfg.get_value("district","line_faults",{})
	feeder_on=cfg.get_value("district","feeder_on",true)
	home_changes=cfg.get_value("village","homes",{})
	plant_changes=cfg.get_value("village","plants",{})
	flowers_collected=cfg.get_value("village","flowers",{})
	paddy_day=cfg.get_value("paddy","day",-1.)
	for key in ["paddy_depth","paddy_saturation","paddy_lodged","paddy_cut","paddy_harvest_cycles","paddy_harvested"]:
		var values=cfg.get_value("paddy",key,get(key))
		if values is Array:
			var current:Array=get(key)
			for i in mini(values.size(),current.size()):current[i]=values[i]
	paddy_handfuls=maxi(0,cfg.get_value("paddy","handfuls",0))
	var sheaves=cfg.get_value("paddy","sheaves",PackedVector3Array())
	if sheaves is PackedVector3Array:paddy_sheaves=sheaves
	var sizes=cfg.get_value("paddy","sheaf_sizes",PackedByteArray())
	if sizes is PackedByteArray:paddy_sheaf_sizes=sizes
	var packed=cfg.get_value("village","traffic",PackedByteArray())
	if packed is PackedByteArray and not packed.is_empty():
		var raw:PackedByteArray=packed.decompress(WIDTH*HEIGHT,FileAccess.COMPRESSION_DEFLATE)
		if raw.size()==WIDTH*HEIGHT:
			use_map.set_data(WIDTH,HEIGHT,false,Image.FORMAT_R8,raw)
			dirty=true
	puddle_mm=clampf(cfg.get_value("village","puddle_mm",0.),0.,16.)
	channel_rise=clampf(cfg.get_value("village","channel_rise",0.),0.,.10)
	days=maxf(0.,cfg.get_value("village","days",days))
	moisture=clampf(cfg.get_value("village","moisture",moisture),0.,1.)
	rainfall=maxf(0.,cfg.get_value("village","rainfall",0.))
	var saved=cfg.get_value("village","wear",wear)
	if saved is PackedFloat32Array and saved.size()==wear.size():
		for i in wear.size():wear[i]=clampf(saved[i],0.,1.)

static func save_path()->String:
	return "user://estate-pilot-landscape.cfg" if preload("res://scripts/terrain_chunks.gd").enabled else PATH
