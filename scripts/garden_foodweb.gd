extends Node3D
## Calendar-driven lime butterfly broods and the small predators in each garden.
const BROOD_OFFSETS := [0.,7.,12.,18.]
var game
var meadow
var gardens_by_slot:Dictionary={}
var harvest_step:=-10000000
var patches:Array[Dictionary]=[]
var models:Dictionary={}
var paint:=StandardMaterial3D.new()
var unit_sphere:Array

func _mesh(builder:Callable)->ArrayMesh:
	var surface:=SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	surface.set_material(paint)
	builder.call(surface)
	return surface.commit()

func _oval(s:SurfaceTool,p:Vector3,r:Vector3,color:Color,axes:=Basis.IDENTITY)->void:
	for i in unit_sphere[Mesh.ARRAY_INDEX]:
		var v:Vector3=unit_sphere[Mesh.ARRAY_VERTEX][i]
		s.set_normal(axes*(v/r).normalized())
		s.set_color(color)
		s.add_vertex(p+axes*(v*r))

func _limb(s:SurfaceTool,a:Vector3,b:Vector3,r:float,c:Color)->void:
	var d:=b-a
	var axes:=Basis(Quaternion(Vector3.UP,d.normalized()))
	_oval(s,(a+b)*.5,Vector3(r,d.length()*.55,r),c,axes)

func _facet(s:SurfaceTool,a:Vector3,b:Vector3,c:Vector3,color:Color)->void:
	var normal:=(b-a).cross(c-a).normalized()
	for point in [a,c,b]:
		s.set_color(color)
		s.set_normal(normal)
		s.add_vertex(point)

func _eggs(s:SurfaceTool)->void:
	_oval(s,Vector3.ZERO,Vector3(.0028,.003,.0028),Color("#f1d793"))

func _larva(s:SurfaceTool)->void:
	var jade:=Color("#83ab48")
	for i in 10:
		var x:=(i-4.5)*.0052
		var girth:=.005+.0028*sin(PI*(i+.5)/10.)
		_oval(s,Vector3(x,girth*.72,0),Vector3(.0056,girth,girth),jade.darkened(.15) if i in [2,6] else jade)
		if i in [2,3,6,7]:
			for side in [-1,1]:
				_oval(s,Vector3(x,girth*.74,girth*.87*side),Vector3(.0024,.0017,.0013),Color("#ede6ab"))
	_oval(s,Vector3(.027,.004,0),Vector3(.004,.004,.004),Color("#725635"))

func _pupa(s:SurfaceTool)->void:
	var husk:=Color("#91a46c")
	_limb(s,Vector3.ZERO,Vector3(.010,.039,0),.007,husk)
	for side in [-1,1]:
		_limb(s,Vector3(.008,.028,.003*side),Vector3(.015,.039,.005*side),.0024,husk)
	_limb(s,Vector3(.002,.019,-.006),Vector3(.010,.022,-.006),.0008,Color("#e0d1a5"))

func _wing(s:SurfaceTool)->void:
	# Two scalloped lobes and cream tessellations of a lime swallowtail.
	var rim:=[Vector3(.015,0,.002),Vector3(.031,.002,.045),Vector3(.021,.002,.052),
		Vector3(.010,.002,.048),Vector3(-.002,.001,.040),Vector3(-.009,.001,.038),
		Vector3(-.015,.001,.041),Vector3(-.021,.001,.035),Vector3(-.026,0,.030),
		Vector3(-.024,0,.019),Vector3(-.012,0,.003)]
	var root:=Vector3.ZERO
	for i in rim.size()-1:
		_facet(s,root,rim[i],rim[i+1],Color("#2b2926"))
		if i>0 and i<9:
			_facet(s,rim[i]*.63,rim[i+1]*.72,rim[i]*.87,Color("#ead79b"))
	for i in [1,2,3,5,6,7]:
		var p:Vector3=rim[i]*.92
		_oval(s,p+Vector3.UP*.0004,Vector3(.0014,.0006,.0024),Color("#e9dda4"))
	_oval(s,Vector3(-.019,.001,.024),Vector3(.003,.0008,.0038),Color("#b3663c"))

func _adult(s:SurfaceTool)->void:
	_oval(s,Vector3.ZERO,Vector3(.017,.003,.003),Color("#332f26"))
	for side in [-1,1]:
		_limb(s,Vector3(.012,0,.001*side),Vector3(.023,.004,.006*side),.0006,Color("#342f28"))

func _spider(s:SurfaceTool)->void:
	var ink:=Color("#423325")
	_oval(s,Vector3(0,-.006,0),Vector3(.005,.009,.004),Color("#c09b47"))
	_oval(s,Vector3(0,.003,0),Vector3(.004,.004,.003),ink)
	for side in [-1,1]:
		for i in 4:
			var knee:=Vector3(side*(.011+.002*sin(i)),.016-i*.009,.002)
			var end:=knee+Vector3(.007*side,.010-i*.007,-.003)
			_limb(s,Vector3(0,.004-i*.001,0),knee,.0008,ink)
			_limb(s,knee,end,.0006,ink)
	for i in 3:
		_oval(s,Vector3(0,-.003-i*.003,.0034),Vector3(.003,.0008,.0009),ink)

func _fly(s:SurfaceTool)->void:
	_oval(s,Vector3.ZERO,Vector3(.005,.0026,.0025),Color("#414838"))
	for side in [-1,1]:
		_limb(s,Vector3.ZERO,Vector3(-.006,.002,.006*side),.002,Color("#a9b4aa"))

func _litter(s:SurfaceTool)->void:
	for i in 12:
		var a:=i*2.39996
		var mid:=Vector3(cos(a),0,sin(a))*sqrt(i*.006)
		var axis:=Vector3(sin(i*1.3),.12,cos(i*1.3))*.056
		var across:=Vector3(axis.z,.009,-axis.x)*.35
		var tip:=mid+axis
		var base:=mid-axis
		var spine:=mid+Vector3.UP*.009
		var brown:=Color("#856640").lightened((i%4)*.046)
		for side in [-1,1]:
			_facet(s,base,spine,mid+across*side,brown)
			_facet(s,mid+across*side,spine,tip,brown.darkened(.12))

func _instance(parent:Node3D,key:String,p:Vector3)->MeshInstance3D:
	var part:=MeshInstance3D.new()
	part.name=key
	part.mesh=models[key]
	part.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(part)
	part.position=p
	part.visibility_range_end=18.
	return part

func setup(village,gardens)->void:
	game=village
	meadow=game.get_node_or_null("VillageMeadow") if game is Node else null
	if meadow:meadow.flower_visited.connect(_pollinate)
	paint.vertex_color_use_as_albedo=true
	paint.cull_mode=BaseMaterial3D.CULL_DISABLED
	paint.roughness=.83
	var sphere:=SphereMesh.new()
	sphere.radius=1.
	sphere.height=2.
	sphere.radial_segments=8
	sphere.rings=3
	unit_sphere=sphere.get_mesh_arrays()
	for key in ["eggs","larva","pupa","adult","wing","spider","fly","litter"]:
		models[key]=_mesh(Callable(self,"_"+key))
	models.worm=_mesh(func(s):_oval(s,Vector3.ZERO,Vector3(.007,.003,.003),Color("#a16a57")))
	models.falling_leaf=_mesh(func(st):
		var ca:=Color("#a78347")
		for side in [-1,1]:
			_facet(st,Vector3(-.046,0,0),Vector3(0,.004,.015*side),Vector3(.041,0,0),ca))
	for ripe in [false,true]:
		var color:=Color("#592643") if ripe else Color("#82944c")
		models["ripe" if ripe else "green"]=_mesh(func(st):
			for i in 6:
				var center:=Vector3(cos(i*2.4)*.019,-.012-(i%2)*.011,sin(i*2.4)*.019)
				_limb(st,Vector3.ZERO,center,.0015,Color("#895f40"))
				_oval(st,center,Vector3(.006,.008,.006),color))
	for bed:Dictionary in gardens.beds:
		_build_patch(bed,patches.size())
	_process(0.)

func _build_patch(bed:Dictionary,index:int)->void:
	var site:=Node3D.new()
	add_child(site)
	site.name="GardenLitter%d"%index
	site.global_position=bed.ground
	site.add_to_group("garden_litter")
	var leaves:=_instance(site,"litter",Vector3.UP*.007)
	var falling:=_instance(site,"falling_leaf",Vector3.ZERO)
	falling.hide()
	var leaf:=site.to_local(bed.leaf)
	var a:=site.to_local(bed.web_a)
	var b:=site.to_local(bed.web_b)
	var hub:=(a+b)*.5-Vector3.UP*minf(.14,a.distance_to(b)*.18)
	var across:=(b-a).normalized()
	var height:=Vector3.UP.slide(across).normalized()
	var depth:=across.cross(height).normalized()
	var radius:=minf(.20,a.distance_to(b)*.32)
	var silk:=ImmediateMesh.new()
	var silk_mat:=StandardMaterial3D.new()
	silk_mat.albedo_color=Color(.68,.69,.61,.46)
	silk_mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	silk.surface_begin(Mesh.PRIMITIVE_LINES,silk_mat)
	for i in 12:
		var angle:=TAU*i/12.
		var spoke:=(across*cos(angle)+height*sin(angle)*.87)*radius
		var next:=(across*cos(angle+TAU/12.)+height*sin(angle+TAU/12.)*.87)*radius
		silk.surface_add_vertex(hub)
		silk.surface_add_vertex(hub+spoke)
		for j in range(1,6):
			silk.surface_add_vertex(hub+spoke*j/5.)
			silk.surface_add_vertex(hub+next*j/5.)
		if i in [0,2,4,6,8,10]:
			silk.surface_add_vertex(hub+spoke)
			silk.surface_add_vertex(b if cos(angle)>0 else a)
	silk.surface_end()
	var web:=MeshInstance3D.new()
	web.mesh=silk
	web.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	web.visibility_range_end=14.
	site.add_child(web)
	var flowers=bed.flowers
	var flower:=site.to_local(flowers[index%flowers.size()]) if flowers.size()>0 else leaf
	var save_id:="garden_litter_%d"%int(bed.get("slot",index))
	var saved:Dictionary=game.scenery.life.plant_changes.get(save_id,{})
	var patch:Dictionary={"site":site,"index":index,"leaf":leaf,"flower":flower,"hub":hub,"depth":depth,
		"catch":hub+across*radius*.51-height*radius*.24,"worms":[],"leaves":leaves,"falling":falling,"twig":a,"save_id":save_id,"taken":float(saved.get("taken",-INF)),"bed":bed}
	if bed.has("leaf_mesh"):patch.original_leaf=bed.leaf_mesh.mesh
	for key in ["eggs","larva","pupa","adult"]:
		patch[key]=_instance(site,key,leaf)
	patch.wings=[]
	for side in [-1,1]:
		var wing:=_instance(patch.adult,"wing",Vector3.ZERO)
		wing.scale.z=side
		patch.wings.append(wing)
	patch.spider=_instance(site,"spider",hub)
	patch.spider.basis=Basis(across,height,depth)
	patch.fly=_instance(site,"fly",hub)
	for i in 8:patch.worms.append(_instance(site,"worm",Vector3.ZERO))
	site.set_meta("patch_index",index)
	patches.append(patch)
	var step:=floori(float(game.scenery.life.days)*4.)
	patch.soil=saved
	if not saved.has("step"):
		saved.step=step
		saved.mass=.70
		saved.humus=.48
	game.scenery.life.plant_changes[save_id]=saved
	var slot:int=bed.get("slot",index)
	patch.slot=slot
	patch.heads={}
	gardens_by_slot[slot]=patch
	patch.visits_key="garden_flowers_%d"%slot
	var visits:Dictionary=game.scenery.life.plant_changes.get(patch.visits_key,{})
	game.scenery.life.plant_changes[patch.visits_key]=visits
	patch.visits=visits
	for idx:int in bed.get("fruiting_heads",{}):
		var head:Dictionary=bed.fruiting_heads[idx]
		var perch:=Node3D.new()
		add_child(perch)
		perch.global_position=head.perch
		perch.name="IxoraFruit%d_%d"%[slot,idx]
		perch.add_to_group("garden_fruit")
		perch.set_meta("slot",slot)
		perch.set_meta("flower_index",idx)
		var berries:=_instance(perch,"green",Vector3.ZERO)
		patch.heads[idx]={"site":perch,"berries":berries,"flowers":head.cluster}

func _pollinate(slot:int,index:int)->void:
	if not gardens_by_slot.has(slot):return
	var patch:Dictionary=gardens_by_slot[slot]
	var key:=str(index)
	var record:Dictionary=patch.visits.get(key,{})
	var day:float=game.scenery.life.days
	record.visits=int(record.get("visits",0))+1
	record.last_visit=day
	if patch.heads.has(index) and day>=float(record.get("reopen",-INF)):
		record.set_day=day
		record.reopen=day+13.
		record.harvested=false
	patch.visits[key]=record

func _fruit_stage(p:Dictionary,index:int,day:float)->void:
	var head:Dictionary=p.heads[index]
	var record:Dictionary=p.visits.get(str(index),{})
	var age:=day-float(record.get("set_day",INF))
	var fruiting:=age>=.5 and day<float(record.get("reopen",-INF))
	var present:bool=fruiting and not record.get("harvested",false)
	var ripe:=present and age>=5.
	head.berries.visible=present
	if present:
		head.berries.mesh=models.ripe if ripe else models.green
		head.berries.scale=Vector3.ONE*lerpf(.28,1.,smoothstep(.5,5.,age))
	head.flowers.visible=not fruiting
	if meadow:meadow.mark_bloom(p.slot,index,not fruiting)
	head.site.set_meta("fruit_available",ripe)
	head.site.set_meta("available",ripe)

func take_fruit(site:Node3D)->bool:
	if not is_instance_valid(site) or site.get_parent()!=self or not site.get_meta("fruit_available",false):return false
	var patch:Dictionary=gardens_by_slot[site.get_meta("slot")]
	var idx:int=site.get_meta("flower_index")
	var record:Dictionary=patch.visits[str(idx)]
	record.harvested=true
	record.reopen=float(game.scenery.life.days)+3.
	_fruit_stage(patch,idx,game.scenery.life.days)
	return true

func _soil(p:Dictionary,day:float,wet:float)->void:
	var step:=floori(day*4.)
	var soil:Dictionary=p.soil
	var rain_day:float=soil.get("wet_day",-INF)
	# Apply historical rainfall before recording the present shower.
	var record_rain:=wet>.12 and (day-rain_day>=.015 or rain_day>day)
	if step==int(soil.step) and not p.get("soil_dirty",true):
		if record_rain:soil.wet_day=day
		return
	p.soil_dirty=false
	if step<int(soil.step) or step-int(soil.step)>480:
		soil.step=step if step<int(soil.step) else step-480
		soil.mass=.7
		soil.humus=.48
	# Quarter-day accounting keeps the same food stock across frame rates and reloads.
	for n in range(int(soil.step)+1,step+1):
		var date:=n*.25
		var history:=exp(-(date-rain_day)/2.) if date>=rain_day else 0.
		var season:=.5+.5*cos((date-35.)*TAU/365.)
		var fall:=.009+.014*season
		if posmod(n+int(p.slot)*3,15)==0:fall+=.23
		var decomposed:=float(soil.mass)*(.025+.056*history)
		soil.mass=clampf(float(soil.mass)+fall-decomposed,0.,2.)
		soil.humus=clampf(float(soil.humus)*.969+decomposed*.90,0.,1.6)
	soil.step=step
	if record_rain:soil.wet_day=day
	p.site.set_meta("litter_mass",soil.mass)
	p.site.set_meta("decomposed_mass",soil.humus)
	p.leaves.scale=Vector3.ONE*clampf(.5+float(soil.mass)*.62,.5,1.48)

func take_worm(site:Node3D)->bool:
	if not is_instance_valid(site) or site.get_parent()!=self or not site.get_meta("worms_available",false):return false
	var patch:Dictionary=patches[int(site.get_meta("patch_index"))]
	patch.taken=game.scenery.life.days
	patch.soil_dirty=true
	patch.soil.taken=patch.taken
	patch.soil.humus=maxf(0.,float(patch.soil.humus)-.085)
	site.set_meta("worms_available",false)
	for segment:Node3D in patch.worms:segment.hide()
	return true

func _process(_delta:float)->void:
	if not game:return
	var day:float=game.scenery.life.days
	var hour:float=game.weather.hour(day)
	var damp:bool=game.weather.rain>.12 or game.scenery.life.puddle_mm>.16
	var seconds:float=day*1440.
	var camera:=get_viewport().get_camera_3d()
	var step:=floori(day*24.)
	var check_fruit:=harvest_step!=step
	harvest_step=step
	for patch in patches:
		if check_fruit:
			for idx:int in patch.heads:_fruit_stage(patch,idx,day)
		_soil(patch,day,game.weather.rain)
		var age:=fposmod(day+float(BROOD_OFFSETS[patch.index%BROOD_OFFSETS.size()]),28.)
		var t:=seconds+float(patch.index)*8.7
		var stage:="eggs" if age<3. else "larva" if age<15. else "pupa" if age<23. else "adult"
		var site:Node3D=patch.site
		if site.get_meta("lime_stage","")!=stage:
			for key in ["eggs","larva","pupa","adult"]:patch[key].visible=key==stage
			site.set_meta("lime_stage",stage)
		if patch.has("original_leaf") and patch.bed.has("leaf_nibbled"):
			var host:MeshInstance3D=patch.bed.leaf_mesh
			var target_mesh:Mesh=patch.bed.leaf_nibbled if age>=7. else patch.original_leaf
			if host.mesh!=target_mesh:host.mesh=target_mesh
		var moist_recently:bool=day>=float(patch.soil.get("wet_day",-INF)) and day-float(patch.soil.get("wet_day",-INF))<.8
		var forage:bool=float(patch.soil.humus)>=.18 and (damp or moist_recently or hour>=17.5 or hour<6.5) and (day<patch.taken or day-patch.taken>.035)
		if not site.has_meta("worms_available") or site.get_meta("worms_available")!=forage:site.set_meta("worms_available",forage)
		# All calendar and forage state stays live outside the close-up viewing range.
		site.visible=not camera or site.global_position.distance_squared_to(camera.global_position)<22.*22.
		if not site.visible:continue
		var fall_t:=fposmod(day*4.+float(patch.slot)*3.,15.)*360./5.
		patch.falling.visible=fall_t<1.
		if fall_t<1.:
			patch.falling.position=Vector3(patch.twig).lerp(Vector3(-.07,.012,.06),fall_t)+Vector3(.09*sin(fall_t*TAU),0,.045*sin(fall_t*TAU*2.))*sin(PI*fall_t)
			patch.falling.rotation=Vector3(fall_t*5.,fall_t*4.,sin(fall_t*7.)*.75)
		if stage=="larva":
			patch.larva.position=patch.leaf+Vector3(.012*sin(t*.65),-.001,.008)
			patch.larva.rotation.y=-.36+.055*sin(t*4.)
			patch.larva.scale=Vector3.ONE*lerpf(.48,1.,(age-3.)/12.)
			patch.larva.scale.x*=1.+.06*sin(t*4.)
		elif stage=="adult":
			var flight:=smoothstep(23.004,23.03,age)
			patch.pupa.visible=age<23.03
			patch.adult.scale=Vector3.ONE*lerpf(.48,1.,smoothstep(23.,23.004,age))
			var rest:bool=hour<6.5 or hour>18. or game.weather.rain>.3
			var flutter:=0. if rest else smoothstep(.08,.65,sin(t*.26))
			var perch:Vector3=(Vector3(patch.leaf)+Vector3.UP*.035).lerp(patch.flower,flight)
			patch.adult.position=perch+Vector3(sin(t*1.4)*.16,.14+.09*sin(t*.95),cos(t*1.4)*.13)*flutter*flight+Vector3.UP*.008
			patch.adult.rotation.y=t*1.4 if flutter>.1 else .6
			for w in 2:
				patch.wings[w].rotation.x=(1.-w*2.)*(.84+.58*sin(t*(27. if flutter>.1 else 2.)))
		for i in patch.worms.size():
			var segment:Node3D=patch.worms[i]
			segment.visible=forage
			if forage:
				segment.position=Vector3(.084+i*(.0078+.0014*sin(t*2.1)),.005,.05+sin(t*2.1-i*.48)*.009)
				segment.rotation.y=cos(t*2.1-i*.48)*.40
		_hunt(patch,t)

func _hunt(p:Dictionary,t:float)->void:
	var cycle:=fposmod(t,35.)
	var contact:Vector3=p.catch
	var source:Vector3=p.flower+Vector3.UP*.035
	var approach:=smoothstep(0.,12.,cycle)
	var wander:=Vector3(sin(t*5.)*.10,cos(t*4.1)*.08,sin(t*2.3)*.09)
	p.fly.visible=cycle<18.
	p.fly.position=source.lerp(contact,approach)+wander*(1.-approach)
	if cycle>=12. and cycle<18.:
		p.fly.position+=Vector3(p.depth)*.004*sin(t*39.)*(1.-smoothstep(12.,18.,cycle))
	var pursuit:=smoothstep(12.35,15.,cycle)*(1.-smoothstep(19.,23.,cycle))
	p.spider.position=Vector3(p.hub).lerp(contact,pursuit)
