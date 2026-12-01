extends Node3D

# The road-facing thresholds stay at their original surveyed positions.
const EstateArt=preload("res://scripts/estate_house_materials.gd")
var estate_surfaces:Array[ShaderMaterial]=[]
const Layout=preload("res://scripts/house_layout.gd")
const PLANS=Layout.PLANS
var scene
var slot:int
var width:float
var depth:float
var front:Vector3
var floor_at:Vector3
var kind:String
var timber:Material
var finish:ShaderMaterial
var yard=preload("res://scripts/homestead_yard.gd").new()
var fixtures:Array=[]
var roofs:Array=[]
var tube:MeshInstance3D
var light:OmniLight3D
var powered:=false
var damage_meshes:Array=[]
var applied_marks:=0
var furniture:Dictionary={}
var place_setting:Node3D
var toolshed=preload("res://scripts/household_tools.gd").new()
var loft_base:=Vector3.ZERO
var loft_landing:=Vector3.ZERO
var loft_chest:=Vector3.ZERO

func build(source,index:int,origin:Vector3)->void:
	scene=source
	slot=index
	var plan:Array=PLANS[index]
	kind=plan[0];width=plan[1];depth=plan[2]
	var h:float=plan[3]
	var raised:=.17 if kind=="hut" else .47 if kind=="mana" else .34
	front=origin+Vector3(0,raised,2.4)
	floor_at=front-Vector3.BACK*depth*.5
	finish=scene.limewash(Color(plan[4]))
	if EstateArt.active(self):EstateArt.apply(self,finish,"limewash")
	timber=scene.material(Color("#5a4834"))
	var stone:Material=EstateArt.surface(self,"laterite") if EstateArt.active(self) else scene.material(Color("#825c46"))
	var room_doors:Array=[]
	physical_box(Vector3(width+.48,raised+.22,depth+.48),floor_at-Vector3.UP*(raised+.22)*.5,stone)
	for sign_x in [-1.,1.]:
		if slot in [1,3] and sign_x<0:
			var door_z:float=-depth*.17
			for end in [-1.,1.]:
				var edge:float=end*depth*.5
				var jamb:float=door_z+end*.58
				solid(Vector3(.2,h,absf(edge-jamb)),floor_at+Vector3(-width*.5,h*.5,(edge+jamb)*.5),finish)
			solid(Vector3(.2,h-2.10,1.16),floor_at+Vector3(-width*.5,(h+2.10)*.5,door_z),finish)
			room_doors.append(opening("door",floor_at+Vector3(-width*.5,0,door_z),1.16,2.10,PI/2.))
		else:solid(Vector3(.2,h,depth),floor_at+Vector3(sign_x*width*.5,h*.5,0),finish)
	solid(Vector3(width,h,.2),front+Vector3(0,h*.5,-depth),finish)
	var gaps:Array=[[-.82,.82,0.,2.13,"door"]]
	for side in [-1.,1.]:
		var x:float=side*width*.32
		gaps.append([x-.50,x+.50,.95,1.95,"shutter"])
	gaps.sort_custom(func(a,b):return a[0]<b[0])
	var edge:=-width*.5
	for g in gaps:
		var left:=float(g[0]);var right:=float(g[1]);var sill:=float(g[2]);var top:=float(g[3])
		solid(Vector3(left-edge,h,.2),front+Vector3((left+edge)*.5,h*.5,0),finish)
		if sill>0.:solid(Vector3(right-left,sill,.2),front+Vector3((left+right)*.5,sill*.5,0),finish)
		solid(Vector3(right-left,h-top,.2),front+Vector3((left+right)*.5,(top+h)*.5,0),finish)
		fixtures.append(opening(g[4],front+Vector3((left+right)*.5,sill,0),right-left,top-sill,0.,g[4]=="door"))
		edge=right
	solid(Vector3(width*.5-edge,h,.2),front+Vector3((edge+width*.5)*.5,h*.5,0),finish)
	var porch:float=Layout.PORCH[slot]
	physical_box(Vector3(width+.45,raised+.2,porch),front+Vector3(0,-(raised+.2)*.5,porch*.5),stone)
	# Each tread meets the surveyed ground, including on a downhill approach.
	if kind!="mana":
		for i in range(1,24):
			var z:=front.z+porch+(i-.5)*.33
			var tread_y:=front.y-i*.115
			var ground:float=minf(scene.height_at(front.x,z-.17),scene.height_at(front.x,z+.17))
			if tread_y<=ground:break
			physical_box(Vector3(1.72,tread_y-ground+.15,.336),Vector3(front.x,(tread_y+ground-.15)*.5,z),stone)
	var center:=floor_at+Vector3(0,h,porch*.5)
	var extent:=Vector2(width+1.15,depth+porch+1.)
	if kind=="mana":
		upper_wing(h)
		preload("res://scripts/nalukettu.gd").new().build(self,h,porch)
		room_doors.append(opening("door",front+Vector3.UP*h,1.,2.08))
	else:roof(center,extent,.68 if kind=="hut" else .43)
	if porch>.5 and kind!="mana":
		for x in [-width*.44,width*.44]:
			solid(Vector3(.16,h,.16),front+Vector3(x,h*.5,porch-.15),timber)
	var kitchen_side:=1. if index%2==0 else -1.
	var kitchen:=floor_at+Vector3(kitchen_side*(width*.5-1.1),0,-depth*.5+1.)
	solid(Vector3(1.72,.73,.77),kitchen+Vector3.UP*.365,stone)
	var brass:Material=scene.material(Color("#ac8447"),.38,.60)
	var clay:Material=scene.material(Color("#764430"))
	vessel(kitchen+Vector3(-.4,.74,0),.24,.26,clay)
	vessel(kitchen+Vector3(.31,.74,0),.23,.13,brass)
	vessel(kitchen+Vector3(.63,.74,.13),.07,.12,brass)
	var shelf:=kitchen+Vector3(0,1.53,-.65)
	solid(Vector3(1.65,.07,.35),shelf,timber)
	for i in 3:vessel(shelf+Vector3(-.50+i*.42,.04,0),.11,.16,brass)
	toolshed.build(self,kitchen,kitchen_side)
	finish.set_shader_parameter("hearth",kitchen)
	finish.set_shader_parameter("floor_y",front.y)
	rooms(h,kitchen_side,room_doors)
	var lamp_mat:=StandardMaterial3D.new()
	lamp_mat.albedo_color=Color("#e1e2d2");lamp_mat.emission_enabled=true;lamp_mat.emission=Color("#f5f1dc")
	var fixture_at:=front+Vector3(-width*.5+.16,h-.43,-depth*.32)
	solid(Vector3(.09,.15,1.29),fixture_at,timber)
	var glass:=CylinderMesh.new()
	glass.top_radius=.025;glass.bottom_radius=.025;glass.height=1.20
	tube=scene.mesh_node(glass,lamp_mat,fixture_at+Vector3.RIGHT*.078)
	tube.rotation.x=PI/2.
	light=OmniLight3D.new();light.omni_range=minf(width,7.8);light.light_color=Color("#f5f1df");light.light_energy=2.15
	light.shadow_enabled=true;light.distance_fade_enabled=true;light.distance_fade_begin=18.
	add_child(light);light.position=tube.position+Vector3.RIGHT*.10
	var switch_at:=front+Vector3(1.05,1.32,-.14)
	solid(Vector3(.14,.19,.06),switch_at,scene.material(Color("#d0bda0")))
	var toggle:=solid(Vector3(.046,.085,.045),switch_at-Vector3.BACK*.05,timber)
	fixtures.append({"type":"switch","point":switch_at,"toggle":toggle})
	if slot==5:
		var board_at:=front+Vector3(0,2.23,.155)
		solid(Vector3(2.55,.27,.07),board_at,timber)
		var board:=Label3D.new()
		board.font=preload("res://scripts/malayalam_sign.tres");board.text=plan[5];board.font_size=44;board.pixel_size=.0023;board.outline_size=0
		add_child(board);board.position=board_at+Vector3.BACK*.041
	# Append after the original fixtures to retain their save keys.
	var span:=width*.55 if slot in [1,3] else width if kind!="mana" else width*.5-2.7
	var side:float=-kitchen_side if kind=="mana" else -1.
	var hub:=floor_at+Vector3(side*(width-span)*.5,h,.21*depth if kind!="mana" else 0.)
	ceiling_fan(hub,span,Vector3(side,0,0),"hall",Vector3(front.x+side*(width*.5-.16),front.y+1.30,hub.z))
	var bedroom_span:=width*.5-2.7 if kind=="mana" else width*.5
	var bedroom_x:=-kitchen_side*(width-bedroom_span)*.5
	var bedroom_z:=-depth*.33
	var bedroom_hub:=floor_at+Vector3(bedroom_x,h,bedroom_z)
	ceiling_fan(bedroom_hub,bedroom_span,Vector3.FORWARD,"bedroom",floor_at+Vector3(bedroom_x,1.30,-depth*.5+.15))
	if kind=="mana":
		var deck_hub:=floor_at+Vector3((width*.5+1.9)*.5,h+2.55,-depth*.30)
		ceiling_fan(deck_hub,width*.5-1.9,Vector3.FORWARD,"upstairs",Vector3(deck_hub.x,floor_at.y+h+1.30,floor_at.z-depth*.5+.15))
	fixtures.append_array(room_doors)
	yard.build(self,porch)
	if slot in [1,2]:preload("res://scripts/thulasi_thara.gd").place(self)
	preload("res://scripts/homestead_livestock.gd").install(self)
	if slot in [1,3]:storage_loft()
	refresh()

func upper_wing(h:float)->void:
	var inner:=1.90
	var outer:=width*.5
	var stair_x:=outer-.91
	var stair_w:=1.18
	var stair_edge:=stair_x-stair_w*.5
	var deck:=floor_at+Vector3.UP*h
	physical_box(Vector3(stair_edge-inner,.16,depth),deck+Vector3((stair_edge+inner)*.5,-.08,0),timber)
	# Leave room by the front shutter for a walker to turn onto the first tread.
	var start_z:=depth*.5-1.60
	var n:=ceili(h/.16)
	var end_z:=start_z-n*.29
	for i in n:
		var rise:float=(i+1)*h/n
		physical_box(Vector3(stair_w,.12,.30),floor_at+Vector3(stair_x,rise-.06,start_z-(i+.5)*.29),timber)
	var landing:=end_z+depth*.5
	physical_box(Vector3(outer-stair_edge,.16,landing),deck+Vector3((outer+stair_edge)*.5,-.08,end_z-landing*.5),timber)
	physical_box(Vector3(.15,.88,3.8),deck+Vector3(inner,.44,0),finish)
	# Guard the long stair opening above head height of the flight.
	physical_box(Vector3(.085,.88,start_z-end_z),deck+Vector3(stair_edge,.44,(start_z+end_z)*.5),timber)

func storage_loft()->void:
	# Partial timber floor below the ridge; leave the veranda and room fan open overhead.
	var deck_w:=width*.40
	var floor_y:=2.20
	var centre:=floor_at+Vector3((width-deck_w)*.5,floor_y,.55)
	physical_box(Vector3(deck_w,.12,2.48),centre-Vector3.UP*.06,timber)
	for i in 4:
		solid(Vector3(deck_w,.13,.09),centre+Vector3(0,-.18,(i-1.5)*.65),timber)
	loft_landing=centre+Vector3(-deck_w*.5+.36,.03,.66)
	loft_base=loft_landing+Vector3(-.85,-floor_y,0)
	for z in [-.24,.24]:
		solid(Vector3(.055,floor_y,.055),loft_base+Vector3(.45,floor_y*.5,z),timber)
	for i in 8:
		var rung:=BoxMesh.new();rung.size=Vector3(.055,.045,.53)
		scene.mesh_node(rung,timber,loft_base+Vector3(.45,.24+i*.26,0))
	loft_chest=centre+Vector3(deck_w*.5-.64,0,-.46)
	physical_box(Vector3(.87,.44,.52),loft_chest+Vector3.UP*.22,timber)
	solid(Vector3(.91,.06,.55),loft_chest+Vector3.UP*.47,timber)
	solid(Vector3(.07,.10,.03),loft_chest+Vector3(0,.40,.285),scene.material(Color("#a1854e")))
	
func loft_options(pos:Vector3)->Array:
	var choices:Array=[]
	var chest_label:="Store harvested rice" if scene.life.paddy_handfuls>0 else "Collect stored rice" if int(settings().get("stored_rice",0))>0 else "Inspect empty loft chest"
	if loft_landing==Vector3.ZERO:return choices
	for pair in [[loft_base,"up","Climb to the thattinpuram"],[loft_landing,"down","Climb down the loft ladder"],[loft_chest,"chest",chest_label]]:
		var d:Vector3=pos-Vector3(pair[0])
		if absf(d.y)>.62 or Vector2(d.x,d.z).length()>1.1:continue
		choices.append({"id":"home-%d-%s"%[slot,pair[1]],"label":pair[2],"enabled":true,"reason":"","distance":d.length(),"hint":"E · interact"})
	return choices

func rooms(h:float,kitchen_side:float,room_doors:Array)->void:
	var divider:=-depth*.09
	var opening_width:=1.08
	if kind=="mana":
		# Doors lead from the open courtyard passage into the two side wings.
		for side in [-1.,1.]:
			for end in [-1.,1.]:
				var length:=(depth-opening_width)*.5
				solid(Vector3(.13,h,length),floor_at+Vector3(side*2.7,h*.5,end*(length+opening_width)*.5),finish)
			var threshold:=floor_at+Vector3(side*2.7,0,0)
			solid(Vector3(.13,h-2.07,opening_width),threshold+Vector3.UP*(h+2.07)*.5,finish)
			room_doors.append(opening("door",threshold,opening_width,2.07,-side*PI/2.))
	else:
		for side in [-1.,1.]:
			var room_width:=width*.5
			var door_width:=room_width-.12 if slot==0 and side==kitchen_side else opening_width
			var strip:=(room_width-door_width)*.5
			for jamb in [-1.,1.]:
				var x:float=side*room_width*.5+jamb*(strip+door_width)*.5
				solid(Vector3(strip,h,.13),floor_at+Vector3(x,h*.5,divider),finish)
			solid(Vector3(door_width,h-2.07,.13),floor_at+Vector3(side*room_width*.5,(h+2.07)*.5,divider),finish)
			if not (slot==0 and side==kitchen_side):
				room_doors.append(opening("door",floor_at+Vector3(side*room_width*.5,0,divider),door_width,2.07,PI))
		var length:=depth*.5+divider
		solid(Vector3(.13,h,length),floor_at+Vector3(0,h*.5,divider-length*.5),finish)
	var bed:=floor_at+Vector3(-kitchen_side*(width*.5-.63),0,-depth*.5+1.15)
	var mattress:Material=scene.material(Color("#a99f7b"))
	solid(Vector3(.84,.13,1.83),bed+Vector3.UP*.33,timber)
	solid(Vector3(.80,.09,1.78),bed+Vector3.UP*.44,mattress)
	solid(Vector3(.54,.10,.29),bed+Vector3(0,.53,-.63),mattress)
	for x in [-.33,.33]:
		for z in [-.79,.79]:solid(Vector3(.08,.29,.08),bed+Vector3(x,.145,z),timber)

	furniture.bed={"anchor":bed+Vector3.UP*.485,"approach":bed+Vector3.RIGHT*kitchen_side*.88}
	dining_corner()

func dining_corner()->void:
	# Keep the narrow central aisle and both bedroom doorways clear.
	var table:=front+Vector3(-width*.5+.71,0,-.72)
	var chair:=table+Vector3.FORWARD*.91
	physical_box(Vector3(.92,.075,.63),table+Vector3.UP*.735,timber)
	physical_box(Vector3(.45,.065,.44),chair+Vector3.UP*.4175,timber)
	for x in [-1.,1.]:
		for z in [-1.,1.]:
			solid(Vector3(.065,.70,.065),table+Vector3(x*.37,.35,z*.235),timber)
			var tall:=.88 if z<0 else .39
			solid(Vector3(.052,tall,.052),chair+Vector3(x*.18,tall*.5,z*.173),timber)
	physical_box(Vector3(.41,.16,.045),chair+Vector3(0,.77,-.174),timber)
	furniture.chair={"anchor":chair+Vector3.UP*.45,"approach":chair+Vector3.RIGHT*.60}
	furniture.table={"anchor":table,"approach":table+Vector3.RIGHT*.78}
	place_setting=Node3D.new()
	add_child(place_setting)
	place_setting.position=table+Vector3.UP*.774
	var leaf:=SphereMesh.new()
	leaf.radius=.24;leaf.height=.009;leaf.radial_segments=14;leaf.rings=3
	var plate:=MeshInstance3D.new()
	plate.mesh=leaf;plate.material_override=scene.material(Color("#627e38"))
	place_setting.add_child(plate);plate.scale.z=.60
	var rib:=BoxMesh.new();rib.size=Vector3(.44,.003,.006)
	var midrib:=MeshInstance3D.new()
	midrib.mesh=rib;midrib.material_override=scene.material(Color("#9da753"))
	place_setting.add_child(midrib);midrib.position.y=.005
	var steel:Material=scene.material(Color("#a8b1ab"),.27,.78)
	var cup:=CylinderMesh.new()
	cup.top_radius=.038;cup.bottom_radius=.028;cup.height=.092;cup.cap_top=false
	var tumbler:=MeshInstance3D.new()
	tumbler.mesh=cup;tumbler.material_override=steel
	place_setting.add_child(tumbler);tumbler.position=Vector3(.28,.046,-.11)

func furniture_options(pos:Vector3)->Array:
	var choices:Array=[]
	for item in furniture:
		var offset:Vector3=pos-furniture[item].approach
		if absf(offset.y)>.35 or Vector2(offset.x,offset.z).length()>.68:continue
		var label:String={"bed":"Lie down on the bed","chair":"Sit on the chair","table":"Clear the place setting" if place_setting.visible else "Set the table with a banana leaf"}[item]
		choices.append({"id":"home-%d-%s"%[slot,item],"label":label,"enabled":true,"reason":"","distance":offset.length(),"hint":"E · interact"})
	return choices

var fans:Array[Dictionary]=[]

func ceiling_fan(mount:Vector3,span:float,wall_normal:Vector3,room:String,panel:Vector3)->void:
	var enamel:Material=scene.material(Color("#665345") if slot%2==0 else Color("#aca38b"),.45)
	var beam:=BoxMesh.new();beam.size=Vector3(span,.13,.13)
	scene.mesh_node(beam,timber,mount+Vector3.UP*.17)
	var stem:=CylinderMesh.new();stem.height=.23;stem.top_radius=.021;stem.bottom_radius=.021
	scene.mesh_node(stem,enamel,mount+Vector3.UP*.005)
	var rotor:=Node3D.new()
	add_child(rotor);rotor.position=mount-Vector3.UP*.13
	var motor:=CylinderMesh.new();motor.height=.12;motor.top_radius=.105;motor.bottom_radius=.12
	var casing:=MeshInstance3D.new();casing.mesh=motor;casing.material_override=enamel;rotor.add_child(casing)
	# A narrow neck and rounded tip give the stamped metal blades their silhouette.
	var blade:=CylinderMesh.new()
	blade.radial_segments=12;blade.rings=0
	blade.top_radius=1.;blade.bottom_radius=1.;blade.height=.02
	for i in 3:
		var arm:=Node3D.new();rotor.add_child(arm);arm.rotation.y=i*TAU/3.
		var part:=MeshInstance3D.new();part.mesh=blade;part.material_override=enamel;arm.add_child(part)
		part.position.x=.385;part.rotation.x=.14;part.scale=Vector3(.245,1.,.085)
		var neck:=MeshInstance3D.new()
		var strap:=BoxMesh.new();strap.size=Vector3(.15,.021,.053)
		neck.mesh=strap;neck.material_override=enamel;arm.add_child(neck);neck.position.x=.14
	var plate_size:=Vector3(.09,.21,.17) if wall_normal.x!=0 else Vector3(.17,.21,.09)
	solid(plate_size,panel,timber)
	var knob:=BoxMesh.new();knob.size=Vector3(.045,.073,.045)
	var dial=scene.mesh_node(knob,enamel,panel-wall_normal*.063)
	var fan:={"type":"fan","room":room,"point":panel,"wall_normal":wall_normal,"rotor":rotor,"dial":dial,"speed":0.,"setting":0}
	fixtures.append(fan)
	fans.append(fan)

func _process(dt:float)->void:
	for fan in fans:
		var target:float=fan.setting*4.2 if powered else 0.
		fan.speed=move_toward(fan.speed,target,dt*(3.7 if target>fan.speed else 1.65))
		fan.rotor.rotation.y=fmod(fan.rotor.rotation.y+fan.speed*dt,TAU)

func solid(size:Vector3,at:Vector3,mat:Material)->MeshInstance3D:
	return scene.box(size,at,mat,"home/%d/building"%slot)

func physical_box(size:Vector3,at:Vector3,mat:Material)->void:
	var mesh:=BoxMesh.new();mesh.size=size
	var node:MeshInstance3D=scene.mesh_node(mesh,mat,at)
	var body:=StaticBody3D.new();node.add_child(body)
	var shape:=BoxShape3D.new();shape.size=size
	var collider:=CollisionShape3D.new();collider.shape=shape;body.add_child(collider)
	scene.animal_solids.append(collider)

func opening(type:String,at:Vector3,w:float,h:float,yaw:float=0.,bolted:bool=false)->Dictionary:
	var frame:=Node3D.new()
	add_child(frame)
	frame.position=at
	frame.rotation.y=yaw
	var leaves:Array=[]
	for side in [-1.,1.]:
		var pivot:=StaticBody3D.new()
		frame.add_child(pivot);pivot.position=Vector3(side*w*.5,0,.13 if type=="shutter" else -.10)
		var size:=Vector3(w*.5-.014,h-.025,.065)
		var mesh:=BoxMesh.new();mesh.size=size
		var leaf:=MeshInstance3D.new();leaf.mesh=mesh;leaf.material_override=timber
		pivot.add_child(leaf);leaf.position=Vector3(-side*w*.25,h*.5,0)
		var shape:=BoxShape3D.new();shape.size=size
		var collider:=CollisionShape3D.new();collider.shape=shape;pivot.add_child(collider);collider.position=leaf.position
		scene.animal_solids.append(collider)
		for y in [.20,.78]:
			var bar:=MeshInstance3D.new();var rail:=BoxMesh.new();rail.size=Vector3(size.x*.92,.065,.026)
			bar.mesh=rail;bar.material_override=timber;leaf.add_child(bar);bar.position=Vector3(0,(y-.5)*h,.039)
		leaves.append(pivot)
	var fixture:Dictionary={"type":type,"point":at+Vector3.UP*h*.5,"leaves":leaves,"frame":frame,"width":w}
	if bolted:
		var bolt:=BoxMesh.new();bolt.size=Vector3(.38,.045,.048)
		var bar:=MeshInstance3D.new();bar.mesh=bolt;bar.material_override=scene.material(Color("#433d34"),.65,.55)
		leaves[0].add_child(bar);bar.position=Vector3(w*.5-.23,1.13,-.075)
		for offset in [-.26,-.10,.08]:
			var guide:=BoxMesh.new();guide.size=Vector3(.038,.082,.078)
			var keeper:=MeshInstance3D.new();keeper.mesh=guide;keeper.material_override=timber
			var leaf:int=0 if offset<0 else 1
			leaves[leaf].add_child(keeper);keeper.position=Vector3((w*.5 if leaf==0 else -w*.5)+offset,1.13,-.074)
		fixture.bolt=bar;fixture.rest_x=bar.position.x
	return fixture

func roof(at:Vector3,extent:Vector2,pitch:float)->void:
	var ridge:=at+Vector3.UP*extent.y*.5*pitch
	# Close each pitched end just inside the overhang. Wall tops meet the sloping soffit.
	var inset:=minf(.48,extent.x*.05)
	var half:=extent.y*.5-.24
	for side in [-1.,1.]:
		var x:float=side*(extent.x*.5-inset)
		var section:=PackedVector2Array([Vector2(-half,-.05),Vector2(half,-.05),Vector2(half,.24*pitch),Vector2(0,extent.y*.5*pitch),Vector2(-half,.24*pitch)])
		var end_wall:=CSGPolygon3D.new();end_wall.polygon=section;end_wall.depth=.11
		end_wall.material=finish;end_wall.rotation.y=PI/2
		add_child(end_wall);end_wall.position=at+Vector3(x,0,0)
	for side in [-1.,1.]:
		var rail:=BoxMesh.new();rail.size=Vector3(extent.x-.15,.26,.13)
		scene.mesh_node(rail,timber,at+Vector3(0,.03,side*(extent.y*.5-.22)))
	var tile:Material=scene.material(Color("#8d583c") if kind!="hut" else Color("#8e7954"))
	if EstateArt.active(self):tile=EstateArt.surface(self,"clay-tile")
	var rafters:Array[Transform3D]=[]
	var battens:Array[Transform3D]=[]
	var covering:Array[Transform3D]=[]
	var span:=extent.y*.5*sqrt(1.+pitch*pitch)
	for side in [-1.,1.]:
		var slope:=Basis(Vector3.RIGHT,side*atan(pitch))
		var mid:=ridge+Vector3(0,-extent.y*.25*pitch,side*extent.y*.25)
		var panel:=BoxMesh.new();panel.size=Vector3(extent.x,.09,span)
		var node:MeshInstance3D=scene.mesh_node(panel,tile,mid);node.basis=slope
		for i in range(ceili(extent.x/.61)+1):
			var x:=lerpf(-extent.x*.5+.07,extent.x*.5-.07,float(i)/ceili(extent.x/.61))
			rafters.append(Transform3D(slope.scaled_local(Vector3(.085,.14,span)),mid+Vector3(x,-.19,0)))
		var rows:=ceili(span/.30)
		for i in rows:
			var pos:=mid+slope*Vector3(0,0,side*((i+.5)/rows-.5)*span)
			battens.append(Transform3D(slope.scaled_local(Vector3(extent.x,.055,.065)),pos-Vector3.UP*.077))
			covering.append(Transform3D(slope.scaled_local(Vector3(extent.x,.045,.10)),pos+Vector3.UP*.056))
		var ribs:=ceili(extent.x/(.18 if kind!="hut" else .075))
		for i in ribs:
			covering.append(Transform3D(slope.scaled_local(Vector3(.035,.038,span)),mid+Vector3((float(i)/ribs-.5)*extent.x,.057,0)))
	var unit:=BoxMesh.new();unit.size=Vector3.ONE
	scene.instances(unit,timber,rafters);scene.instances(unit,timber,battens);scene.instances(unit,tile,covering)
	scene.rain_shelter(at,extent)
	roofs.append({"ridge":ridge,"extent":extent,"pitch":pitch})

func vessel(at:Vector3,r:float,h:float,mat:Material)->void:
	var profile:=[Vector2(.45,0),Vector2(.98,.38),Vector2(.93,.80),Vector2(.82,1.),Vector2(.73,1.),Vector2(.82,.42),Vector2(.32,.14)]
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in range(profile.size()-1):
		for i in 16:
			for delta in [Vector2i(0,0),Vector2i(1,0),Vector2i(1,1),Vector2i(0,0),Vector2i(1,1),Vector2i(0,1)]:
				var q:Vector2=profile[j+delta.y];var a:float=(i+delta.x)*TAU/16.
				st.add_vertex(Vector3(cos(a)*q.x*r,q.y*h,sin(a)*q.x*r))
	st.generate_normals();mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	scene.mesh_node(st.commit(),mat,at)

func settings()->Dictionary:
	return scene.life.home_changes.get(str(slot),{})

func refresh()->void:
	yard.refresh(self)
	var saved:=settings()
	place_setting.visible=saved.get("table_set",false)
	for mat in estate_surfaces:mat.set_shader_parameter("wetness",scene.life.moisture)
	finish.set_shader_parameter("age",clampf(.12+slot*.066+float(scene.life.days)/3650.,0.,1.))
	for i in fixtures.size():
		var f:Dictionary=fixtures[i]
		if f.type=="fan":
			f.setting=clampi(int(saved.get(str(i),0)),0,3)
			f.dial.rotation=Vector3(f.wall_normal)*float(f.setting)*.68
			continue
		var on:bool=saved.get(str(i),false)
		if f.type=="switch":
			f.toggle.rotation.x=.3 if on else -.3
			light.visible=powered and on
			tube.material_override.emission_energy_multiplier=2.1 if light.visible else 0.
		elif not f.has("target") or f.target!=on:
			var animate:bool=f.has("target")
			f.target=on
			if f.has("swing") and f.swing.is_valid():f.swing.kill()
			if animate:f.swing=create_tween().set_parallel(true).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
			for j in 2:
				var angle:float=(1. if j==0 else -1.)*(1.52 if f.type=="door" else -2.65) if on else 0.
				if animate:
					if f.type=="door":f.leaves[j].set_meta(&"animal_swing",f.swing)
					f.swing.tween_property(f.leaves[j],"rotation:y",angle,.55)
				else:f.leaves[j].rotation.y=angle
		if f.has("bolt"):
			var latched:bool=saved.get("saksha",false)
			if not f.has("locked"):f.bolt.position.x=f.rest_x+(.22 if latched else 0.)
			elif latched!=f.locked:
				if f.has("slide") and f.slide.is_valid():f.slide.kill()
				f.slide=create_tween()
				f.slide.tween_property(f.bolt,"position:x",f.rest_x+(.22 if latched else 0.),.20)
			f.locked=latched
	var marks:Array=saved.get("marks",[])
	while applied_marks<marks.size():
		show_mark(marks[applied_marks]);applied_marks+=1

func options(pos:Vector3)->Array:
	var result:Array=loft_options(pos)
	result.append_array(yard.options(self,pos))
	result.append_array(toolshed.options(self,pos))
	if absf(pos.x-front.x)>width or absf(pos.z-floor_at.z)>depth:return result
	result.append_array(furniture_options(pos))
	for i in fixtures.size():
		var f:Dictionary=fixtures[i]
		var delta:Vector3=pos-f.point
		var distance:=Vector2(delta.x,delta.z).length()
		if distance>1.48 or absf(delta.y)>2.:continue
		if f.type=="fan":
			if delta.dot(Vector3(f.wall_normal))>.08 or absf(delta.y+1.30)>.65:continue
			var next:=(int(f.setting)+1)%4
			result.append({"id":"home-%d-%d"%[slot,i],"label":"Set "+str(f.room)+" fan to "+str(["off","low","medium","high"][next]),"enabled":true,"hint":"E · turn regulator","reason":"","distance":distance})
			continue
		if f.type=="switch" and pos.z>front.z-.10:continue
		var on:bool=settings().get(str(i),false)
		if f.has("bolt") and not on and pos.z<front.z-.20 and absf(delta.y)<1.8:
			result.append({"id":"home-%d-bolt"%slot,"label":"Draw saksha back" if f.locked else "Slide saksha shut","reason":"","hint":"E · slide inside door bolt","enabled":true,"distance":distance-.08 if f.locked or absf(delta.x)<.32 else distance+.08})
		var verb:=("Switch off" if on else "Switch on") if f.type=="switch" else ("Close" if on else "Open")
		var noun:="fluorescent light" if f.type=="switch" else "window shutters" if f.type=="shutter" else "double doors"
		result.append({"id":"home-%d-%d"%[slot,i],"label":verb+" "+noun,"enabled":true,"hint":"E · interact","reason":"","distance":distance})
	result.sort_custom(func(a,b):return a.distance<b.distance)
	return result

func use_fixture(id:String,pos:Vector3,walker:Node3D=null)->String:
	for option in options(pos):
		if option.id!=id:continue
		if id.ends_with("-gate"):return yard.use_gate(self,pos)
		var item:=id.get_slice("-",2)
		if toolshed.points.has(item):
			var message:String=toolshed.use(self,item)
			if item=="well" and walker and not message.is_empty():
				walker.draw_well(toolshed)
			return message
		if item=="table":
			var state:=settings()
			state.table_set=not place_setting.visible
			scene.life.home_changes[str(slot)]=state
			place_setting.visible=state.table_set
			return "You laid out a banana leaf and a steel tumbler." if state.table_set else "You cleared the table."
		if item in ["bed","chair"]:
			if not walker:return ""
			walker.rest_on_furniture(item,furniture[item].anchor)
			return "Resting on the bed." if item=="bed" else "Seated at the table."
		if id.ends_with("-up") or id.ends_with("-down"):
			if walker:walker.settle(loft_landing if id.ends_with("-up") else loft_base,walker.rotation.y)
			return option.label
		if id.ends_with("-chest"):
			var state:=settings()
			var stored:=int(state.get("stored_rice",0))
			var carried:=int(scene.life.paddy_handfuls)
			if carried>0:
				state.stored_rice=stored+carried;scene.life.paddy_handfuls=0
			elif stored>0:
				scene.life.paddy_handfuls=stored;state.stored_rice=0
			else:return "The thattinpuram chest is empty. Bring harvested rice to store here."
			scene.life.home_changes[str(slot)]=state
			return "Stored %d handfuls of rice."%carried if carried>0 else "Collected %d handfuls of rice."%stored
		if id.ends_with("-bolt"):
			var state:=settings()
			for door in fixtures:
				if door.has("bolt") and door.has("swing") and door.swing.is_running():return "Wait for the doors to close."
			state.saksha=not state.get("saksha",false)
			scene.life.home_changes[str(slot)]=state;refresh()
			return "Saksha fastened." if state.saksha else "Saksha released."
		var i:=int(id.get_slice("-",2));var f:Dictionary=fixtures[i]
		if f.has("bolt") and f.locked:return "The saksha is fastened on the inside."
		if f.type=="door":
			if preload("res://scripts/livestock_steering.gd").animal_in_swing(f.leaves):return "An animal is in the doorway."
			var local:Vector3=f.frame.to_local(pos)
			if absf(local.x)<float(f.width)*.5+.18 and local.z> -float(f.width)*.5-.36 and local.z<.17:
				return "Step clear of the swinging doors."
		var saved:=settings()
		if f.type=="fan":saved[str(i)]=(int(f.setting)+1)%4
		else:saved[str(i)]=not saved.get(str(i),false)
		scene.life.home_changes[str(slot)]=saved;refresh()
		if f.type=="door":
			get_tree().call_group("village_soundscape", "play_fixture", "open" if saved[str(i)] else "close", f.frame.global_position + Vector3.UP)
		if f.type=="fan" and f.setting>0 and not powered:return "Fan regulator set · feeder supply is off."
		if f.type=="switch" and saved[str(i)] and not powered:return "Switch on · feeder supply is off."
		return option.label
	return ""

func wall_hit(hit:Dictionary)->void:
	var at:=Vector3(float(hit.x),front.y+.80,float(hit.z))
	var x:=at.x-floor_at.x
	var z:=at.z-floor_at.z
	var side:=absf(absf(x)-width*.5)
	var end:=absf(absf(z)-depth*.5)
	if minf(side,end)>.65 or absf(x)>width*.5+.65 or absf(z)>depth*.5+.65:return
	if side<end:at.x=floor_at.x+signf(x)*(width*.5+.115)
	else:
		if z>0. and absf(x)<.83:return
		at.z=floor_at.z+signf(z)*(depth*.5+.115)
	mark(at,false,side<end)

func roof_hit(before:Vector3,after:Vector3,radius:float)->Dictionary:
	for panel in roofs:
		if panel.has("outline"):
			if not Geometry2D.is_point_in_polygon(Vector2(after.x,after.z),panel.outline):continue
			var plane:Plane=panel.plane
			var y:float=(plane.d-plane.normal.x*after.x-plane.normal.z*after.z)/plane.normal.y+.08+radius
			var old_y:float=(plane.d-plane.normal.x*before.x-plane.normal.z*before.z)/plane.normal.y+.08+radius
			if before.y>=old_y-.005 and after.y<=y:return {"y":y,"slope":absf(plane.normal.z/plane.normal.y),"side":signf(plane.normal.z/plane.normal.y)}
			continue
		var d:Vector3=after-panel.ridge
		if absf(d.x)>panel.extent.x*.5 or absf(d.z)>panel.extent.y*.5:continue
		var y:float=panel.ridge.y-absf(d.z)*panel.pitch+.08+radius
		var old_y:float=panel.ridge.y-absf(before.z-panel.ridge.z)*panel.pitch+.08+radius
		if before.y>=old_y-.005 and after.y<=y:return {"y":y,"slope":panel.pitch,"side":1. if d.z>=0. else -1.}
	return {}

func mark(at:Vector3,on_roof:bool,along_z:bool=false)->void:
	var saved:=settings();var marks:Array=saved.get("marks",[])
	if marks.size()>=24:return
	for existing in marks:
		if Vector3(existing.at).distance_to(at)<.34:return
	marks.append({"at":at,"roof":on_roof,"side":along_z});saved.marks=marks
	scene.life.home_changes[str(slot)]=saved;refresh()

func show_mark(m:Dictionary)->void:
	var piece:=BoxMesh.new()
	piece.size=Vector3(.31,.045,.20) if m.roof else Vector3(.035,.28,.04)
	var node:MeshInstance3D=scene.mesh_node(piece,scene.material(Color("#48382c")),m.at)
	if m.roof:node.rotation.z=.25
	else:
		node.rotation.y=PI/2 if m.side else 0.
		node.rotate_object_local(Vector3.BACK,.39)
