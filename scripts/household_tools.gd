extends RefCounted

var points:Dictionary={}
var moving:Dictionary={}
var products:Dictionary={}
var busy:Dictionary={}
var well_rope:MeshInstance3D
var well_top:Vector3
var rope_end:Vector3
var bucket_water:MeshInstance3D
var pour_stream:MeshInstance3D
var overflow_stream:MeshInstance3D
var overflow_arc:MeshInstance3D
var pot_site:Vector3
var well_phase:=0.
var water_fx
var well_event:=0
var well_tween:Tween
var well_home
var pour_audio_at:=Vector3.ZERO
var sounded_event:=-1
var close_view:=false
var pot_before:=0.
var pot_level:=0.
const BUCKET_SHARE:=.34
const WELL_DURATION:=5.32

# Revolve an open profile, retaining the hollow centre of vessels and stones.
func turned(home,at:Vector3,profile:Array,material:Material)->MeshInstance3D:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in range(profile.size()-1):
		for i in 28:
			for q in [Vector2i(0,0),Vector2i(0,1),Vector2i(1,1),Vector2i(0,0),Vector2i(1,1),Vector2i(1,0)]:
				var angle:float=TAU*(i+q.x)/28.
				var ring:Vector2=profile[j+q.y]
				st.add_vertex(Vector3(cos(angle)*ring.x,ring.y,sin(angle)*ring.x))
	st.generate_normals()
	if material is BaseMaterial3D:material.cull_mode=BaseMaterial3D.CULL_DISABLED
	return home.scene.mesh_node(st.commit(),material,at)

func build(home,kitchen:Vector3,side:float)->void:
	var scene=home.scene
	var granite:Material=scene.material(Color("#4f514c"))
	var ammi:=kitchen+Vector3(-side*.46,0,1.)
	var aattu:=kitchen+Vector3(side*.49,0,1.05)
	points.ammi=ammi
	points.aattu=aattu
	home.physical_box(Vector3(.73,.20,.46),ammi+Vector3.UP*.10,granite)
	moving.ammi=scene.cylinder(ammi+Vector3(-.19,.29,0),ammi+Vector3(.19,.29,0),.087,granite)
	turned(home,aattu,[Vector2(.26,0),Vector2(.32,.24),Vector2(.28,.33),Vector2(.18,.31),Vector2(.06,.12)],granite)
	var pivot:=Node3D.new()
	home.add_child(pivot)
	pivot.position=aattu
	var stone=scene.cylinder(aattu+Vector3(.025,.16,0),aattu+Vector3(.13,.46,0),.092,granite)
	stone.reparent(pivot,true)
	moving.aattu=pivot
	products.ammi=turned(home,ammi+Vector3(-.14,.20,.12),[Vector2(.09,0),Vector2(.055,.035),Vector2(.001,.048)],scene.material(Color("#92542d")))
	products.aattu=turned(home,aattu,[Vector2(.19,.27),Vector2(.001,.27)],scene.material(Color("#d7ccb1")))
	var at:Vector3=home.front+Vector3(home.width*.5+1.8,0,-home.depth*.58)
	at.y=scene.height_at(at.x,at.z)
	points.well=at
	var lining:Material=scene.material(Color("#835842"))
	turned(home,at,[Vector2(.96,-.08),Vector2(.96,.79),Vector2(1.,.82),Vector2(.98,.89),Vector2(.73,.89),Vector2(.73,.015)],lining)
	turned(home,at,[Vector2(.74,.06),Vector2(.001,.06)],scene.material(Color("#244141")))
	for x in [-1.,1.]:
		home.physical_box(Vector3(.12,2.22,.12),at+Vector3(x,1.11,0),home.timber)
	home.physical_box(Vector3(2.17,.13,.14),at+Vector3.UP*2.2,home.timber)
	well_top=at+Vector3.UP*2.14
	var suspended:=at+Vector3.UP*1.14
	var metal:Material=scene.material(Color("#78817e"),.36,.38)
	var bucket:=turned(home,suspended,[Vector2(.001,0),Vector2(.12,0),Vector2(.17,.26),Vector2(.15,.26),Vector2(.11,.025),Vector2(.001,.025)],metal)
	moving.well=bucket
	for i in 10:
		var angle:=PI*i/10.
		var next:=PI*(i+1)/10.
		var a:=Vector3(.16*cos(angle),.25+.16*sin(angle),0)
		var b:=Vector3(.16*cos(next),.25+.16*sin(next),0)
		var wire:Node3D=scene.cylinder(suspended+a,suspended+b,.012,metal)
		wire.reparent(bucket,true)
	var rope:Material=scene.material(Color("#94764d"))
	well_rope=scene.cylinder(suspended,well_top,.014,rope)
	var guide:=at+Vector3(.85,2.14,.75)
	scene.cylinder(well_top,guide,.014,rope)
	scene.cylinder(guide,at+Vector3(.85,.79,.75),.014,rope)
	scene.cylinder(guide,at+Vector3(.85,2.15,0),.037,home.timber)
	var water:=ShaderMaterial.new()
	water.shader=preload("res://scripts/well_water.gdshader")
	var stream_water:ShaderMaterial=water.duplicate()
	stream_water.set_shader_parameter("falling",true)
	bucket_water=turned(home,suspended,[Vector2(1.,0),Vector2(0,0)],water.duplicate())
	bucket_water.reparent(bucket,true)
	pot_site=at+Vector3(1.25,0,.39)
	home.vessel(pot_site,.32,.42,scene.material(Color("#9b7750")))
	products.well=turned(home,pot_site,[Vector2(1.,0),Vector2(0,0)],water)
	pour_stream=scene.cylinder(pot_site,pot_site+Vector3.UP,.026,stream_water)
	overflow_arc=scene.cylinder(pot_site,pot_site+Vector3.UP,.021,stream_water)
	overflow_stream=scene.cylinder(pot_site,pot_site+Vector3.UP,.018,stream_water)
	if preload("res://scripts/terrain_chunks.gd").enabled:
		water_fx=preload("res://adventure/water_effects.gd").new()
		home.add_child(water_fx)
	var saved:Dictionary=home.settings()
	for key in ["ammi","aattu"]:products[key].visible=saved.get("prepared_"+key,false)
	pot_before=clampf(float(saved.get("well_pot_level",1. if saved.get("prepared_well",false) else 0.)),0.,1.)
	well_frame(0.)
	ferns(home,at,lining)

func ferns(home,at:Vector3,_lining:Material)->void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var base:Vector3=home.front+Vector3(home.width*.5+.11,.14,-home.depth*.68)
	for root in [at+Vector3(.66,.16,.70),base]:
		for j in 7:
			var angle:=j*2.4
			var outward:=Vector3(cos(angle),0,sin(angle))
			if root==base:outward.x=absf(outward.x)
			var crosswise:=outward.cross(Vector3.UP)
			for i in range(1,9):
				var t:=i/9.
				var tip:Vector3=root+outward*.32*t+Vector3.UP*(.39*t-.29*t*t)
				for signum in [-1.,1.]:
					for v in [tip,tip+crosswise*signum*.085*sin(t*PI)+outward*.042,tip+outward*.044+Vector3.UP*.012]:
						st.set_normal(Vector3.UP)
						st.add_vertex(v)
	var mat:Material=home.scene.material(Color("#546d37"))
	mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	home.scene.mesh_node(st.commit(),mat)

func options(home,pos:Vector3)->Array:
	var result:Array=[]
	for key in points:
		var p:Vector3=points[key]
		var distance:=Vector2(pos.x-p.x,pos.z-p.z).length()
		if distance<1.58 and absf(pos.y-p.y)<1.5 and not busy.get(key,false):
			var label:String={"well":"Draw well water into the pot","ammi":"Grind spice paste on the ammikallu","aattu":"Grind batter in the aatukallu"}[key]
			result.append({"id":"home-%d-%s"%[home.slot,key],"label":label,"enabled":true,"reason":"","hint":"E · use","distance":distance})
	return result

func place_strand(strand:MeshInstance3D,from:Vector3,to:Vector3,width:float=1.)->void:
	var axis:=to-from
	strand.position=(from+to)*.5
	strand.basis=Basis(Quaternion(Vector3.UP,axis.normalized())).scaled_local(Vector3(width,axis.length(),width))

func well_frame(t:float)->void:
	well_phase=t
	var origin:Vector3=points.well
	var bucket:Node3D=moving.well
	var start:=origin+Vector3.UP*1.14
	var low:=origin-Vector3.UP*.21
	var lip:=origin+Vector3(.99,1.02,.48)
	var dip:=smoothstep(0.,.9,t)-smoothstep(1.3,2.3,t)
	var swing:=smoothstep(2.3,2.85,t)-smoothstep(4.8,WELL_DURATION,t)
	var tilt:=smoothstep(2.85,3.2,t)-smoothstep(4.5,4.8,t)
	bucket.position=start+(low-start)*dip+(lip-start)*swing
	bucket.rotation.z=-1.32*tilt
	rope_end=bucket.transform*Vector3(0,.41,0)
	place_strand(well_rope,rope_end,well_top)
	var poured:=smoothstep(3.2,4.5,t)
	var fill:=smoothstep(.9,1.3,t)*(1.-poured)
	bucket_water.visible=fill>.002
	var bucket_radius:=lerpf(.109,.146,fill)
	bucket_water.position=Vector3.UP*lerpf(.027,.245,fill)
	bucket_water.scale=Vector3(bucket_radius,1,bucket_radius)
	var volume:=pot_before+BUCKET_SHARE*poured
	pot_level=minf(volume,1.)
	var level_height:=lerpf(.059,.416,pot_level)
	var radius:=.32*(lerpf(.32,.82,clampf((level_height/.42-.14)/.28,0.,1.))-.09*clampf((level_height/.42-.42)/.58,0.,1.))
	var surface:Node3D=products.well
	surface.visible=pot_level>.00001
	surface.position=pot_site+Vector3.UP*level_height
	surface.scale=Vector3(radius,1,radius)
	var flow:=smoothstep(3.2,3.32,t)*(1.-smoothstep(4.37,4.5,t))
	var surface_water:ShaderMaterial=products.well.material_override
	surface_water.set_shader_parameter("disturbance",flow)
	pour_stream.visible=flow>.001
	if pour_stream.visible:
		var spout:=bucket.transform*Vector3(.16,.26,0)
		var impact:=Vector3(spout.x+.026, surface.position.y,spout.z)
		surface_water.set_shader_parameter("impact",Vector2(impact.x-pot_site.x,impact.z-pot_site.z)/radius)
		place_strand(pour_stream,spout,impact,maxf(.03,sqrt(flow)))
		if busy.get("well",false) and is_instance_valid(well_home):
			var sample:=preload("res://adventure/well_motion.gd").pour_sample(self)
			if sounded_event!=well_event:
				sounded_event=well_event
				pour_audio_at=sample.impact
				well_home.get_tree().call_group("village_soundscape","play_fixture","pour",pour_audio_at)
			if is_instance_valid(water_fx):
				water_fx.burst("bucket-spill","well",well_event,Transform3D(Basis.IDENTITY,sample.lip),sample.tilt*(.6+.4*sample.fill))
	overflow_stream.visible=pour_stream.visible and volume>1.
	overflow_arc.visible=overflow_stream.visible
	if overflow_stream.visible:
		var rim:=pot_site+Vector3(.182,.419,.182)
		var shoulder:=pot_site+Vector3(.228,.33,.228)
		place_strand(overflow_arc,rim,shoulder,sqrt(flow))
		place_strand(overflow_stream,shoulder,pot_site+Vector3(.255,.012,.255),sqrt(flow))

func use(home,key:String)->String:
	if busy.get(key,false):return ""
	busy[key]=true
	var tween:Tween=home.create_tween()
	var node:Node3D=moving[key]
	var start:=node.position
	if key=="well":
		well_home=home
		well_event+=1
		close_view=false
		well_tween=tween
		pot_before=pot_level
		tween.tween_method(well_frame,0.,WELL_DURATION,WELL_DURATION)
		tween.parallel().tween_callback(func(): home.get_tree().call_group("village_soundscape", "play_fixture", "dip", points.well)).set_delay(.72)
	elif key=="ammi":
		for i in 3:
			tween.tween_property(node,"position:z",start.z+.14,.24)
			tween.tween_property(node,"position:z",start.z-.12,.24)
		tween.tween_property(node,"position",start,.15)
	else:
		node.rotation.y=0.
		tween.tween_property(node,"rotation:y",TAU*3,2.2)
	tween.tween_callback(func():
		if key=="well":
			finish_well(true);return
		products[key].visible=true
		var saved:Dictionary=home.settings()
		saved["prepared_"+key]=true
		home.scene.life.home_changes[str(home.slot)]=saved
		busy.erase(key))
	return {"well":"Drawing a bucket for the water pot.","ammi":"Grinding spices into paste.","aattu":"Turning the stone to grind batter."}[key]


# Cancel keeps the water already poured; skip completes this draw once.
func finish_well(complete:bool)->void:
	if not busy.get("well",false):return
	busy.erase("well")
	if well_tween and well_tween.is_valid():well_tween.kill()
	var committed:=minf(1.,pot_before+BUCKET_SHARE) if complete else pot_level
	pot_before=committed
	well_frame(0.)
	if is_instance_valid(water_fx):water_fx.stop_all()
	close_view=false
	var saved:Dictionary=well_home.settings()
	saved["well_pot_level"]=committed
	if complete:saved["prepared_well"]=true
	well_home.scene.life.home_changes[str(well_home.slot)]=saved
	well_home=null
