extends Node3D

signal flower_visited(slot:int, flower_index:int)

const World := preload("res://scripts/test_world.gd")
# Dry verges surveyed clear of the garden paddy, its channels, and the workshop yard.
const VERGES := [Vector2(1.8, -6.3), Vector2(-8.3, 6.2), Vector2(9.8, 6.4), Vector2(28.4, -7.0)]
const RADIUS := 1.6

var game
var patches: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
var paint := StandardMaterial3D.new()
var cricket_mesh: Mesh
var bee_mesh: Mesh
var butterfly_body: Mesh
var wings: Array[Mesh] = []

# These little models share a palette through vertex colors and use two-sided leaves and wings.
func surface() -> SurfaceTool:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_material(paint)
	return st

func triangle(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, color: Color) -> void:
	var normal := (c-a).cross(b-a).normalized()
	for p in [a,b,c]:
		st.set_normal(normal)
		st.set_color(color)
		st.add_vertex(p)

func rod(st: SurfaceTool, a: Vector3, b: Vector3, radius: float, tip: float, color: Color) -> void:
	var along := (b-a).normalized()
	var x := along.cross(Vector3.RIGHT if absf(along.x)<.8 else Vector3.UP).normalized()
	var z := x.cross(along)
	for i in 5:
		var t := TAU*i/5.
		var u := TAU*(i+1)/5.
		var n := x*cos(t)+z*sin(t)
		var m := x*cos(u)+z*sin(u)
		triangle(st,a+n*radius,b+n*tip,a+m*radius,color)
		if tip>0.:
			triangle(st,a+m*radius,b+n*tip,b+m*tip,color)

func blade(st: SurfaceTool, a: Vector3, direction: Vector3, width: float, color: Color) -> void:
	var side := Vector3(-direction.z,0,direction.x).normalized()*width
	var mid := a+direction*.55+Vector3.UP*direction.length()*.16
	var ridge := mid+Vector3.UP*width*.3
	var end := a+direction
	triangle(st,a,mid-side,ridge,color.darkened(.13))
	triangle(st,mid-side,end,ridge,color.darkened(.13))
	triangle(st,a,ridge,mid+side,color)
	triangle(st,ridge,end,mid+side,color)

func setup(host) -> void:
	game = host
	rng.seed = 6274
	paint.vertex_color_use_as_albedo = true
	paint.vertex_color_is_srgb = true
	paint.cull_mode = BaseMaterial3D.CULL_DISABLED
	paint.roughness = .84
	build_insects()
	var song := chirp()
	for center: Vector2 in VERGES:
		if not World.planting_space(center.x,center.y,RADIUS+.25) or World.road_clearance(center.x,center.y)<RADIUS+.4:
			continue
		make_patch(center,song)

	# A larger clearing behind the workshop uses overlapping drifts with open
	# strips between them. All drifts share one combined vegetation mesh.
	var clearing := Vector2(3.,-27.)
	var drifts: Array[Vector2] = []
	for z in 3:
		for x in 5:
			var offset := Vector2((x-2)*2.9+rng.randf_range(-.7,.7),(z-1)*2.35+rng.randf_range(-.7,.7))
			var at := clearing+offset
			if World.planting_space(at.x,at.y,RADIUS+.5) and World.road_clearance(at.x,at.y)>RADIUS+.5:
				drifts.append(offset)
	if not drifts.is_empty():
		make_patch(clearing,song,drifts)
		var patch:Dictionary=patches.back()
		var chorus:=AudioStreamPlayer3D.new()
		chorus.name="EveningMeadowChorus"
		chorus.stream=preload("res://adventure/assets/audio/village/evening.ogg")
		chorus.stream.loop=true
		chorus.bus=&"Village Life"
		chorus.volume_db=-19.
		chorus.unit_size=3.8
		chorus.max_distance=22.
		add_child(chorus)
		chorus.global_position=patch.cricket.global_position
		patch.chorus=chorus

func make_patch(center: Vector2, song: AudioStream, drifts: Array[Vector2] = [Vector2.ZERO]) -> void:
	var st := surface()
	var flowers := PackedVector3Array()
	var flowering_cohorts:=[surface(),surface(),surface()]
	var grass_colors := [Color("#526c36"),Color("#768744"),Color("#8a9552"),Color("#426935")]
	for i in 135*drifts.size():
		var ray := Vector2.from_angle(rng.randf()*TAU)
		var p := center + drifts[floori(float(i)/135.)] + ray*sqrt(rng.randf())*RADIUS
		var ground := Vector3(p.x,World.height_at(p.x,p.y)-.014,p.y)
		for j in 5:
			var theta := rng.randf()*TAU
			var lean := rng.randf_range(.035,.15)
			var shoot := Vector3(cos(theta)*lean,rng.randf_range(.10,.31),sin(theta)*lean)
			blade(st,ground,shoot,rng.randf_range(.004,.013),grass_colors[rng.randi_range(0,3)])
		if i % 4 != 0: continue
		var stem := Vector3(ray.x*.055,rng.randf_range(.23,.47),ray.y*.055)
		var top := ground+stem
		rod(st,ground,top,.004,.002,Color("#58763b"))
		for j in 3:
			var angle := i*2.4+j*2.1
			blade(st,ground+stem*(.23+.20*j),Vector3(cos(angle)*.07,.023,sin(angle)*.07),.015,Color("#618042"))
		var petals:SurfaceTool=flowering_cohorts[flowers.size()%3]
		var petal := Color("#f1e9dc") if sin(p.x*1.9+p.y)>.0 else Color("#edc04a")
		for j in 8:
			var angle := j*TAU/8.+i
			var out := Vector3(cos(angle),0,sin(angle))
			var side := Vector3(-out.z,0,out.x)*.009
			var base := top+out*.006
			var mid := top+out*.022+Vector3.UP*.004
			var edge := top+out*.033+Vector3.UP*(.002+.003*sin(j+i))
			var tint := petal.darkened(.04+.045*sin(i+j))
			triangle(petals,base,mid-side,mid+side,tint)
			triangle(petals,mid-side,edge-side*.66,mid+side,petal)
			triangle(petals,mid+side,edge-side*.66,edge+side*.66,petal)
			triangle(petals,edge-side*.66,edge+out*.0025,edge+side*.66,petal)
			triangle(petals,top+Vector3.UP*.006,top+out*.011,top+out.rotated(Vector3.UP,TAU/8.)*.011,Color("#d89525"))
		flowers.append(top+Vector3.UP*.009)
	show_mesh(self,st.commit(),"FloweringVerge",60.)
	var heads:Array[MeshInstance3D]=[]
	for batch:SurfaceTool in flowering_cohorts:
		heads.append(show_mesh(self,batch.commit(),"OpenMeadowFlowers",58.))
	var visitors := flower_visitors(flowers)
	var p := flowers[4]
	var insect := show_mesh(self,cricket_mesh,"FieldCricket",13.)
	insect.position = Vector3(p.x,World.height_at(p.x,p.z)+.009,p.z)
	insect.rotation.y = rng.randf()*TAU
	var voice := AudioStreamPlayer3D.new()
	voice.stream = song
	voice.bus = &"Village Life"
	voice.volume_db = -16
	voice.max_distance = 17.
	voice.unit_size = 2.1
	voice.position = insect.position
	add_child(voice)
	patches.append({"cohorts":heads,"seed":patches.size(),"blooms":flowers,"visitors":visitors,"cricket":insect,"voice":voice,
		"center":Vector3(center.x,p.y,center.y),"call_in":rng.randf_range(.1,2.2)})

# Household flowers share the same landing, flight and daylight behavior as the verges.
func add_garden_flowers(center: Vector3, flowers: PackedVector3Array, slot:int=-1) -> void:
	var visitors:=flower_visitors(flowers)
	for bug in visitors:bug.slot=slot
	patches.append({"slot":slot,"center":center,"blooms":flowers,"visitors":visitors})

func flower_visitors(flowers: PackedVector3Array) -> Array[Dictionary]:
	var visitors: Array[Dictionary] = []
	for i in 3:
		var bee := i==2
		var actor := show_mesh(self,bee_mesh if bee else butterfly_body,"Honeybee" if bee else "Butterfly",22.)
		var fins: Array[MeshInstance3D] = []
		for sign_x in [-1.,1.]:
			var fin := show_mesh(actor,wings[2 if bee else i],"Wing",22.)
			fin.scale.x = sign_x
			fins.append(fin)
		var index := rng.randi_range(0,flowers.size()-1)
		actor.position = flowers[index]
		actor.rotation.y = rng.randf()*TAU
		visitors.append({"actor":actor,"wings":fins,"bee":bee,"flying":false,"index":index,
			"time":0.,"duration":rng.randf_range(.3,2.),"phase":rng.randf()*TAU})
	return visitors

func show_mesh(parent: Node3D, mesh: Mesh, label: String, distance: float) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.name = label
	instance.mesh = mesh
	instance.visibility_range_end = distance
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(instance)
	return instance

# Wing patterns are concentric panels bounded by dark veins and scalloped margins.
func wing_mesh(outline: PackedVector2Array, fill: Color, butterfly: bool) -> Mesh:
	var st := surface()
	var root := Vector3(.006,0,0)
	var margin := Color("#312925") if butterfly else Color("#a9a99c")
	for i in outline.size():
		var a := Vector3(outline[i].x,0,outline[i].y)
		var j := (i+1)%outline.size()
		var b := Vector3(outline[j].x,0,outline[j].y)
		triangle(st,root,a,b,margin)
		var inner_a := root.lerp(a.lerp(b,.05),.80)+Vector3.UP*.00035
		var inner_b := root.lerp(a.lerp(b,.95),.80)+Vector3.UP*.00035
		triangle(st,root+Vector3.UP*.00035,inner_a,inner_b,fill)
		if butterfly and i in [1,2,3]:
			var spot := root.lerp((a+b)*.5,.90)+Vector3.UP*.0005
			triangle(st,spot+Vector3.LEFT*.002,spot+Vector3.FORWARD*.0018,spot+Vector3.RIGHT*.002,Color.IVORY)
	return st.commit()

func build_insects() -> void:
	var wing := PackedVector2Array([Vector2(.003,-.009),Vector2(.029,-.039),Vector2(.063,-.047),Vector2(.068,-.035),
		Vector2(.053,-.014),Vector2(.037,-.001),Vector2(.049,.008),Vector2(.044,.028),Vector2(.031,.035),Vector2(.015,.029),Vector2(.003,.011)])
	wings.append(wing_mesh(wing,Color("#d68035"),true))
	wings.append(wing_mesh(wing,Color("#e0d27c"),true))
	wings.append(wing_mesh(PackedVector2Array([Vector2(.002,-.006),Vector2(.019,-.014),Vector2(.025,-.008),Vector2(.019,.001),Vector2(.006,.008)]),Color("#d4d6bd"),false))
	for species in ["butterfly","bee","cricket"]:
		var st := surface()
		var cricket: bool = species=="cricket"
		var bee: bool = species=="bee"
		var length := .040 if cricket else .022
		var width := .009 if bee else .011 if cricket else .0038
		var dark := Color("#493527") if cricket else Color("#32281f")
		var prev := Vector3(0,0,-length*.9)
		var r := .002
		for k in 7:
			var t := float(k+1)/7.
			var next := Vector3(0,0,lerpf(-length*.9,length,t))
			var radius := width*sqrt(maxf(.008,1.-pow(t*2.-1.,2)))
			rod(st,prev,next,r,radius,Color("#cb973b") if bee and k in [2,4] else dark)
			prev=next
			r=radius
		for side in [-1.,1.]:
			var head := Vector3(side*width*.55,0,-length*.8)
			rod(st,head,head+Vector3(side*.009,.009,-length*(1.2 if cricket else .45)),.0011,.0003,dark)
			for k in 3:
				var hip := Vector3(0,0,(k-1)*length*.24)
				var knee := hip+Vector3(side*width*1.5,.012 if cricket and k==2 else -.002,length*.68 if cricket and k==2 else 0.)
				var foot := knee+Vector3(side*width*.8,-knee.y-.008,length*.37)
				rod(st,hip,knee,.0032 if cricket and k==2 else .001,.0015,dark)
				rod(st,knee,foot,.0014,.00045,dark)
		match species:
			"bee": bee_mesh = st.commit()
			"cricket": cricket_mesh = st.commit()
			"butterfly": butterfly_body = st.commit()

func advance_visitor(b: Dictionary, flowers: PackedVector3Array, dt: float, open_heads:=PackedInt32Array()) -> void:
	b.time += dt
	b.phase += dt*(105. if b.bee else 43.)
	var actor: Node3D = b.actor
	if b.time >= b.duration:
		b.time = 0.
		if b.flying:
			b.flying = false
			actor.position = flowers[b.index]
			if b.has("slot") and (open_heads.is_empty() or open_heads.has(b.index)):
				flower_visited.emit(b.slot,b.index)
			b.duration = rng.randf_range(1.8,4.2)
		else:
			b.flying = true
			b.start = actor.position
			# Stems are batched by drift. Prefer a nearby flower even in the large clearing.
			var next: int = b.index
			for attempt in 12:
				var candidate := (int(b.index)+rng.randi_range(1,flowers.size()-1))%flowers.size()
				if (open_heads.is_empty() or open_heads.has(candidate)) and flowers[candidate].distance_squared_to(actor.position)<10.:
					next = candidate
					break
			if next == b.index:
				var left := posmod(int(b.index)-1, flowers.size())
				var right := (int(b.index)+1)%flowers.size()
				next = left if actor.position.distance_squared_to(flowers[left])<actor.position.distance_squared_to(flowers[right]) else right
			if not open_heads.is_empty() and not open_heads.has(next):
				next=open_heads[0]
				for idx in open_heads:
					if flowers[idx].distance_squared_to(actor.position)<flowers[next].distance_squared_to(actor.position):next=idx
			b.index = next
			var delta := flowers[b.index]-actor.position
			b.duration = clampf(delta.length()/(1.3 if b.bee else .8),.65,3.8)
			actor.rotation.y = atan2(-delta.x,-delta.z)
	if b.flying:
		var t: float = b.time/b.duration
		var arch := sin(PI*t)
		var sway := .025 if b.bee else .11
		actor.position = (b.start as Vector3).lerp(flowers[b.index],smoothstep(0.,1.,t)) + arch*Vector3(
			sway*sin(10.*t),(.22 if b.bee else .47)+sway*sin(15.*t),sway*cos(9.*t))
	var flap := (.54+.46*sin(float(b.phase))) if b.flying else (.12 if b.bee else 1.03+.16*cos(float(b.phase)*.08))
	b.wings[0].rotation.z = -flap
	b.wings[1].rotation.z = flap

func chirp() -> AudioStreamWAV:
	var rate := 22050
	var pcm := PackedByteArray()
	pcm.resize(int(rate*.31)*2)
	for i in pcm.size()/2:
		var t := float(i)/rate
		var stroke := fmod(t,.075)/.075
		var env := pow(sin(PI*clampf(stroke/.72,0.,1.)),2.)
		var call := sin(TAU*(4250.*t+95.*t*t))+.16*sin(TAU*8490.*t)
		pcm.encode_s16(i*2,roundi(11200.*env*call))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = rate
	stream.data = pcm
	return stream

# Rain on previous days influences flowers and insect activity after a shower clears.
func recent_rain(days:float, rain:float, record:Dictionary)->float:
	var last:float=record.get("wet_day",-100000.)
	if rain>.14 and (days-last>=.015 or last>days):
		last=days
		record.wet_day=days
	return exp(-maxf(0.,days-last)/2.) if last<=days else 0.

func _flowering(p:Dictionary,day:float,wet:float)->void:
	var bucket:=floori(day*4.)
	var damp_bucket:=roundi(wet*8.)
	var revision:int=p.get("bloom_revision",0)
	if p.get("calendar_bucket",-10000000)==bucket and p.get("damp_bucket",-1)==damp_bucket and p.get("built_revision",-1)==revision:return
	p.calendar_bucket=bucket
	p.damp_bucket=damp_bucket
	var count:int=p.blooms.size()
	var mask:=7
	if p.has("cohorts"):
		var phase:=fposmod(day+p.seed*1.8,12.)
		var active:=clampi(1+floori(2.5*(.5+.5*sin(phase*TAU/12.))+.9*wet),1,3)
		mask=0
		for i in 3:
			var open:=posmod(i+floori(day/4.)+int(p.seed),3)<active
			p.cohorts[i].visible=open
			if open:mask|=1<<i
	if p.get("mask",-1)==mask and p.get("built_revision",-1)==revision:return
	var blocked:Dictionary=p.get("closed_heads",{})
	var indices:=PackedInt32Array()
	for i in count:
		if mask&(1<<(i%3)) and not blocked.has(i):indices.append(i)
	p.open_heads=indices
	p.mask=mask
	p.built_revision=revision

func mark_bloom(slot:int,idx:int,open:bool)->void:
	for patch in patches:
		if patch.get("slot",-1)!=slot:continue
		var closed:Dictionary=patch.get("closed_heads",{})
		if open==not closed.has(idx):return
		if open:closed.erase(idx)
		else:closed[idx]=true
		patch.closed_heads=closed
		patch.bloom_revision=int(patch.get("bloom_revision",0))+1
		return

func _process(dt: float) -> void:
	if not game or not game.adventure_ready: return
	if not game.focused or game.menu_open or game.adventure_hud.is_map_open(): return
	var viewer: Vector3 = game.camera.global_position
	var life=game.scenery.life
	var day:float=life.days
	var hour:float=game.weather.hour(day)
	var rain:float=game.weather.rain
	var changes:Dictionary=life.get("plant_changes") if life.get("plant_changes") is Dictionary else {}
	var record:Dictionary=changes.get("meadow_weather",{})
	var wet:=recent_rain(day,rain,record)
	if not record.is_empty():changes["meadow_weather"]=record
	var daylight:=smoothstep(5.9,8.,hour)*(1.-smoothstep(16.4,18.4,hour))
	for patch in patches:
		_flowering(patch,day,wet)
		var near:bool=viewer.distance_squared_to(patch.center)<24.*24.
		var heads:PackedInt32Array=patch.open_heads
		var bloom_fraction:=float(heads.size())/float(patch.blooms.size())
		var abundance:=clampi(ceili((1.+bloom_fraction*1.55+wet*.85)*daylight*(1.-smoothstep(.08,.63,rain))),0,3)
		patch.active_visitors=abundance
		for i in patch.visitors.size():
			var visitor:Dictionary=patch.visitors[i]
			# Bees remain active during shorter dry intervals than butterflies.
			var rank:int=(i+1)%3 if rain>.12 else i
			var active:bool=rank<abundance and not heads.is_empty()
			visitor.actor.visible=active and near
			if active:
				if not heads.has(visitor.index):
					visitor.flying=false
					visitor.time=visitor.duration
				# Distant garden visitors still complete their real routes at a coarser cadence.
				if near:advance_visitor(visitor,patch.blooms,dt,heads)
				elif patch.has("slot"):
					visitor.distant_dt=float(visitor.get("distant_dt",0.))+dt
					if visitor.distant_dt>=.8:
						advance_visitor(visitor,patch.blooms,visitor.distant_dt,heads)
						visitor.distant_dt=0.
		if not patch.has("cricket"):continue
		var night:=hour>=17.8 or hour<5.8
		var audible:bool=near and night and rain<.68 and not game.sound.muted
		patch.cricket.visible=near and (night or rain<.4)
		if patch.has("chorus") and patch.chorus.playing!=audible:
			if audible:patch.chorus.play()
			else:patch.chorus.stop()
		if not audible:
			if patch.voice.playing:patch.voice.stop()
			continue
		patch.call_in-=dt
		if patch.call_in<=0.:
			var activity:=.58+.62*wet+.35*bloom_fraction
			patch.call_in=rng.randf_range(.85,3.2)/activity
			patch.cricket.rotation.z=rng.randf_range(-.075,.075)
			patch.voice.pitch_scale=rng.randf_range(.93,1.06)
			patch.voice.global_position=patch.cricket.global_position
			patch.voice.play()
